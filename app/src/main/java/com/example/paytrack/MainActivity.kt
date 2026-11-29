package com.example.paytrack

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.paytrack.data.AppDatabase
import com.example.paytrack.data.BiometricAuthHelper
import com.example.paytrack.data.BiometricAvailability
import com.example.paytrack.data.CloudBackupRepository
import com.example.paytrack.data.NetworkMonitor
import com.example.paytrack.data.PayslipRepository
import com.example.paytrack.ui.AuthScreen
import com.example.paytrack.ui.BiometricLockScreen
import com.example.paytrack.ui.PayTrackScreen
import com.example.paytrack.ui.PayslipViewModel
import com.example.paytrack.ui.theme.PayTrackTheme
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore

class MainActivity : FragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            PayTrackTheme {
                AppContent(activity = this)
            }
        }
    }
}

@Composable
fun AppContent(activity: FragmentActivity) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var currentUser by remember { mutableStateOf(Firebase.auth.currentUser) }

    var biometricAvailability by remember {
        mutableStateOf(BiometricAuthHelper.checkAvailability(context))
    }
    var biometricLockEnabled by remember {
        mutableStateOf(BiometricAuthHelper.isLockEnabled(context))
    }
    var isUnlocked by remember {
        mutableStateOf(!biometricLockEnabled)
    }
    var lockErrorMessage by remember { mutableStateOf<String?>(null) }
    var promptTrigger by remember { mutableIntStateOf(0) }
    var lastBackgroundedAtMillis by remember { mutableLongStateOf(0L) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            currentUser = auth.currentUser
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose {
            Firebase.auth.removeAuthStateListener(listener)
        }
    }

    // Re-lock automatically when returning after >15s in background, and refresh enrollment status
    DisposableEffect(lifecycleOwner, biometricLockEnabled) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> {
                    lastBackgroundedAtMillis = System.currentTimeMillis()
                }
                Lifecycle.Event.ON_RESUME -> {
                    val freshAvailability = BiometricAuthHelper.checkAvailability(context)
                    biometricAvailability = freshAvailability
                    if (freshAvailability !is BiometricAvailability.Available) {
                        biometricLockEnabled = false
                        isUnlocked = true
                    } else if (
                        biometricLockEnabled &&
                        isUnlocked &&
                        lastBackgroundedAtMillis > 0L &&
                        (System.currentTimeMillis() - lastBackgroundedAtMillis) >= 15_000L
                    ) {
                        isUnlocked = false
                        lockErrorMessage = null
                        promptTrigger++
                    }
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    val viewModel: PayslipViewModel = viewModel(
        factory = remember(context) {
            val appContext = context.applicationContext
            val database = AppDatabase.getInstance(appContext)
            val localRepo = PayslipRepository(database.payslipDao())
            val networkMonitor = NetworkMonitor(appContext)
            val lazyCloudRepo = lazy {
                val databaseId = appContext.getString(R.string.firestore_database_id)
                val firestore = FirebaseFirestore.getInstance(databaseId)
                CloudBackupRepository(firestore)
            }
            PayslipViewModel.Factory(
                repository = localRepo,
                cloudRepositoryProvider = { lazyCloudRepo.value },
                networkMonitor = networkMonitor,
                initialUserId = Firebase.auth.currentUser?.uid,
                initialDisplayName = Firebase.auth.currentUser?.displayName.orEmpty()
            )
        }
    )

    LaunchedEffect(currentUser?.uid, currentUser?.displayName) {
        viewModel.onAuthUserChanged(
            userId = currentUser?.uid,
            displayName = currentUser?.displayName.orEmpty()
        )
    }

    if (currentUser == null) {
        AuthScreen(
            onAuthSuccess = {
                currentUser = Firebase.auth.currentUser
            }
        )
    } else if (biometricLockEnabled && !isUnlocked) {
        BiometricLockScreen(
            errorMessage = lockErrorMessage,
            autoPromptTrigger = promptTrigger,
            onRequestAuthenticate = {
                lockErrorMessage = null
                BiometricAuthHelper.authenticate(
                    activity = activity,
                    title = "Unlock PayTrack",
                    subtitle = "Use your fingerprint, face, or screen lock",
                    onSuccess = {
                        lockErrorMessage = null
                        isUnlocked = true
                    },
                    onError = { err ->
                        lockErrorMessage = err
                    }
                )
            }
        )
    } else {
        PayTrackScreen(
            viewModel = viewModel,
            isSignedIn = true,
            biometricLockEnabled = biometricLockEnabled,
            biometricAvailability = biometricAvailability,
            onToggleBiometricLock = { enableRequested ->
                if (biometricAvailability !is BiometricAvailability.Available) {
                    BiometricAuthHelper.openSecuritySettings(context)
                } else {
                    BiometricAuthHelper.authenticate(
                        activity = activity,
                        title = if (enableRequested) "Enable App Lock" else "Disable App Lock",
                        subtitle = "Confirm your identity to update PayTrack lock settings",
                        onSuccess = {
                            BiometricAuthHelper.setLockEnabled(context, enableRequested)
                            biometricLockEnabled = enableRequested
                            isUnlocked = true
                        },
                        onError = { _ -> }
                    )
                }
            },
            onOpenBiometricSettings = {
                BiometricAuthHelper.openSecuritySettings(context)
            },
            onLockNow = {
                if (biometricLockEnabled && biometricAvailability is BiometricAvailability.Available) {
                    lockErrorMessage = null
                    isUnlocked = false
                    promptTrigger++
                }
            },
            onAuthSuccess = { currentUser = Firebase.auth.currentUser },
            onSignedOut = { currentUser = null }
        )
    }
}
