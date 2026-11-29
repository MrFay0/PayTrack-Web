package com.example.paytrack.data

import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

sealed interface BiometricAvailability {
    data object Available : BiometricAvailability
    data object NotEnrolled : BiometricAvailability
    data object Unavailable : BiometricAvailability
}

object BiometricAuthHelper {
    private const val PREFS_NAME = "paytrack_security_prefs"
    private const val KEY_BIOMETRIC_LOCK_ENABLED = "biometric_lock_enabled"
    private const val KEY_USER_SET_PREFERENCE = "biometric_lock_user_configured"

    private fun allowedAuthenticators(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        } else {
            BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        }
    }

    fun checkAvailability(context: Context): BiometricAvailability {
        val manager = BiometricManager.from(context.applicationContext)
        return when (manager.canAuthenticate(allowedAuthenticators())) {
            BiometricManager.BIOMETRIC_SUCCESS -> BiometricAvailability.Available
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> BiometricAvailability.NotEnrolled
            else -> {
                // Fallback check for biometric-only hardware on older vendor ROMs
                when (manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)) {
                    BiometricManager.BIOMETRIC_SUCCESS -> BiometricAvailability.Available
                    BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> BiometricAvailability.NotEnrolled
                    else -> BiometricAvailability.Unavailable
                }
            }
        }
    }

    /**
     * Defaults to enabled automatically on devices with enrolled biometrics/screen lock
     * so user privacy is protected immediately, while never locking out devices without
     * biometrics enrolled.
     */
    fun isLockEnabled(context: Context): Boolean {
        val availability = checkAvailability(context)
        if (availability !is BiometricAvailability.Available) return false
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_USER_SET_PREFERENCE, false)) {
            return true
        }
        return prefs.getBoolean(KEY_BIOMETRIC_LOCK_ENABLED, true)
    }

    fun setLockEnabled(context: Context, enabled: Boolean) {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putBoolean(KEY_USER_SET_PREFERENCE, true)
            .putBoolean(KEY_BIOMETRIC_LOCK_ENABLED, enabled)
            .apply()
    }

    fun authenticate(
        activity: FragmentActivity,
        title: String = "Unlock PayTrack",
        subtitle: String = "Use your fingerprint, face, or screen lock",
        onSuccess: () -> Unit,
        onError: (String) -> Unit
    ) {
        val executor = ContextCompat.getMainExecutor(activity)
        val callback = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                super.onAuthenticationSucceeded(result)
                onSuccess()
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                super.onAuthenticationError(errorCode, errString)
                val message = when (errorCode) {
                    BiometricPrompt.ERROR_USER_CANCELED,
                    BiometricPrompt.ERROR_NEGATIVE_BUTTON,
                    BiometricPrompt.ERROR_CANCELED -> "Authentication cancelled. Tap Unlock to try again."
                    BiometricPrompt.ERROR_LOCKOUT -> "Too many attempts. Try again in a moment."
                    BiometricPrompt.ERROR_LOCKOUT_PERMANENT -> "Biometrics locked. Unlock your device first."
                    else -> errString.toString().ifBlank { "Authentication failed. Please try again." }
                }
                onError(message)
            }

            override fun onAuthenticationFailed() {
                super.onAuthenticationFailed()
                onError("Not recognized. Try again.")
            }
        }

        val prompt = BiometricPrompt(activity, executor, callback)
        val primaryPromptResult = runCatching {
            val info = BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setAllowedAuthenticators(allowedAuthenticators())
                .build()
            prompt.authenticate(info)
        }

        if (primaryPromptResult.isFailure) {
            // Safe fallback for older vendor ROMs that disallow DEVICE_CREDENTIAL combination
            runCatching {
                val fallbackInfo = BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle("Use your fingerprint or face")
                    .setNegativeButtonText("Cancel")
                    .build()
                prompt.authenticate(fallbackInfo)
            }.onFailure { err ->
                onError(err.message ?: "Biometric authentication is unavailable on this device.")
            }
        }
    }

    fun openSecuritySettings(context: Context) {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Intent(Settings.ACTION_BIOMETRIC_ENROLL).apply {
                putExtra(
                    Settings.EXTRA_BIOMETRIC_AUTHENTICATORS_ALLOWED,
                    BiometricManager.Authenticators.BIOMETRIC_STRONG or
                        BiometricManager.Authenticators.BIOMETRIC_WEAK
                )
            }
        } else {
            Intent(Settings.ACTION_SECURITY_SETTINGS)
        }.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        runCatching { context.startActivity(intent) }.onFailure {
            runCatching {
                val fallback = Intent(Settings.ACTION_SECURITY_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            }
        }
    }
}
