package com.example.paytrack.data

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.util.Log
import androidx.core.content.FileProvider
import com.example.paytrack.BuildConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

data class GitHubReleaseInfo(
    val tagName: String,
    val releaseTitle: String,
    val releaseNotes: String,
    val apkDownloadUrl: String,
    val apkFileName: String,
    val apkSizeBytes: Long,
    val htmlUrl: String
)

sealed interface AppUpdateState {
    data object Idle : AppUpdateState
    data object Checking : AppUpdateState
    data class UpToDate(val currentVersion: String) : AppUpdateState
    data class UpdateAvailable(val release: GitHubReleaseInfo) : AppUpdateState
    data class Downloading(
        val release: GitHubReleaseInfo,
        val progressPercent: Int,
        val downloadedBytes: Long,
        val totalBytes: Long
    ) : AppUpdateState
    data class ReadyToInstall(
        val release: GitHubReleaseInfo,
        val apkFile: File,
        val needsUnknownSourcesPermission: Boolean,
        val signatureMismatch: Boolean = false
    ) : AppUpdateState
    data class Error(val message: String) : AppUpdateState
}

object GitHubUpdateManager {
    private const val TAG = "GitHubUpdateManager"

    fun hasInternetConnection(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun normalizeRepoSlug(raw: String): String {
        return raw.trim()
            .removePrefix("https://github.com/")
            .removePrefix("http://github.com/")
            .removePrefix("github.com/")
            .removeSuffix(".git")
            .trim('/')
    }

    fun isValidRepoSlug(slug: String): Boolean {
        val normalized = normalizeRepoSlug(slug)
        val parts = normalized.split("/")
        return parts.size == 2 && parts[0].isNotBlank() && parts[1].isNotBlank() &&
            !parts[0].equals("owner", ignoreCase = true)
    }

    /**
     * Compares semver-like release tags such as "v1.2.0" vs "1.0.0" or "v2.0" vs "1.9.5".
     */
    fun isNewerVersion(latestTag: String, currentVersion: String): Boolean {
        val latestParts = parseVersionParts(latestTag)
        val currentParts = parseVersionParts(currentVersion)
        val maxLen = maxOf(latestParts.size, currentParts.size)
        for (i in 0 until maxLen) {
            val l = latestParts.getOrElse(i) { 0 }
            val c = currentParts.getOrElse(i) { 0 }
            if (l != c) return l > c
        }
        return false
    }

    private fun parseVersionParts(raw: String): List<Int> {
        val match = Regex("""\d+(?:\.\d+)*""").find(raw) ?: return listOf(0)
        return match.value.split(".").map { it.toIntOrNull() ?: 0 }
    }

    suspend fun checkLatestRelease(
        repoSlug: String,
        currentVersionName: String = BuildConfig.VERSION_NAME
    ): Result<GitHubReleaseInfo?> = withContext(Dispatchers.IO) {
        val slug = normalizeRepoSlug(repoSlug)
        if (!isValidRepoSlug(slug)) {
            return@withContext Result.failure(
                IllegalArgumentException("Set a valid GitHub repository (owner/repo) in Config.")
            )
        }

        try {
            val apiUrl = URL("https://api.github.com/repos/$slug/releases/latest")
            val conn = (apiUrl.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 10_000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "PayTrack-Android/${BuildConfig.VERSION_NAME}")
            }
            try {
                val code = conn.responseCode
                if (code == HttpURLConnection.HTTP_NOT_FOUND) {
                    return@withContext Result.failure(
                        IllegalStateException("No published GitHub Release found for '$slug' yet.")
                    )
                }
                if (code != HttpURLConnection.HTTP_OK) {
                    return@withContext Result.failure(
                        IllegalStateException("GitHub API returned HTTP $code.")
                    )
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val tagName = json.optString("tag_name", "").trim()
                if (tagName.isEmpty() || !isNewerVersion(tagName, currentVersionName)) {
                    return@withContext Result.success(null) // Up to date
                }

                val releaseTitle = json.optString("name", "").trim().ifEmpty { "Version $tagName" }
                val releaseNotes = json.optString("body", "").trim()
                    .ifEmpty { "Bug fixes, improvements, and new features." }
                val htmlUrl = json.optString("html_url", "https://github.com/$slug/releases/latest")

                val assets = json.optJSONArray("assets")
                var apkUrl = ""
                var apkName = "PayTrack.apk"
                var apkSize = 0L

                if (assets != null) {
                    // Prefer an asset explicitly named PayTrack*.apk, otherwise pick the first .apk asset
                    for (i in 0 until assets.length()) {
                        val asset = assets.optJSONObject(i) ?: continue
                        val name = asset.optString("name", "")
                        if (name.endsWith(".apk", ignoreCase = true)) {
                            val url = asset.optString("browser_download_url", "")
                            val size = asset.optLong("size", 0L)
                            if (apkUrl.isEmpty() || name.contains("paytrack", ignoreCase = true)) {
                                apkUrl = url
                                apkName = name
                                apkSize = size
                            }
                        }
                    }
                }

                if (apkUrl.isEmpty()) {
                    return@withContext Result.failure(
                        IllegalStateException("Release $tagName was found, but no .apk asset is attached.")
                    )
                }

                Result.success(
                    GitHubReleaseInfo(
                        tagName = tagName,
                        releaseTitle = releaseTitle,
                        releaseNotes = releaseNotes,
                        apkDownloadUrl = apkUrl,
                        apkFileName = apkName,
                        apkSizeBytes = apkSize,
                        htmlUrl = htmlUrl
                    )
                )
            } finally {
                conn.disconnect()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Failed to check GitHub release for $slug", e)
            Result.failure(e)
        }
    }

    suspend fun downloadApk(
        context: Context,
        release: GitHubReleaseInfo,
        onProgress: (percent: Int, downloadedBytes: Long, totalBytes: Long) -> Unit
    ): Result<File> = withContext(Dispatchers.IO) {
        try {
            val downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                ?: File(context.cacheDir, "updates").apply { mkdirs() }
            if (!downloadDir.exists()) downloadDir.mkdirs()

            val safeTag = release.tagName.replace(Regex("[^a-zA-Z0-9._\\-]"), "_")
            val targetFile = File(downloadDir, "PayTrack-$safeTag.apk")
            if (targetFile.exists()) targetFile.delete()

            // Follow GitHub release redirects (api/github.com -> objects.githubusercontent.com)
            var currentUrl = release.apkDownloadUrl
            var connection: HttpURLConnection? = null
            var redirects = 0
            while (redirects < 5) {
                val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    instanceFollowRedirects = false
                    connectTimeout = 15_000
                    readTimeout = 30_000
                    setRequestProperty("User-Agent", "PayTrack-Android/${BuildConfig.VERSION_NAME}")
                }
                val code = conn.responseCode
                if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                    code == HttpURLConnection.HTTP_MOVED_TEMP ||
                    code == HttpURLConnection.HTTP_SEE_OTHER ||
                    code == 307 || code == 308
                ) {
                    val location = conn.getHeaderField("Location")
                    conn.disconnect()
                    if (location.isNullOrBlank()) {
                        return@withContext Result.failure(IllegalStateException("Redirect missing Location header."))
                    }
                    currentUrl = location
                    redirects++
                } else {
                    connection = conn
                    break
                }
            }

            val finalConn = connection
                ?: return@withContext Result.failure(IllegalStateException("Too many redirects while downloading APK."))

            try {
                if (finalConn.responseCode != HttpURLConnection.HTTP_OK) {
                    return@withContext Result.failure(
                        IllegalStateException("APK download failed with HTTP ${finalConn.responseCode}.")
                    )
                }

                val totalBytes = finalConn.contentLengthLong.takeIf { it > 0 } ?: release.apkSizeBytes
                var downloaded = 0L
                val buffer = ByteArray(16 * 1024)

                finalConn.inputStream.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        var bytesRead = input.read(buffer)
                        var lastReportedPercent = -1
                        while (bytesRead != -1) {
                            output.write(buffer, 0, bytesRead)
                            downloaded += bytesRead
                            val pct = if (totalBytes > 0) {
                                ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                            } else {
                                0
                            }
                            if (pct != lastReportedPercent || bytesRead < buffer.size) {
                                lastReportedPercent = pct
                                onProgress(pct, downloaded, totalBytes)
                            }
                            bytesRead = input.read(buffer)
                        }
                        output.flush()
                    }
                }

                if (!targetFile.exists() || targetFile.length() < 100_000L) {
                    return@withContext Result.failure(
                        IllegalStateException("Downloaded APK file appears incomplete or invalid.")
                    )
                }
                onProgress(100, targetFile.length(), targetFile.length())
                Result.success(targetFile)
            } finally {
                finalConn.disconnect()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "APK download failed", e)
            Result.failure(e)
        }
    }

    fun canInstallPackages(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun openUnknownAppSourcesSettings(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
    }

    @Suppress("DEPRECATION")
    fun doApkSignaturesMatchInstalledApp(context: Context, apkFile: File): Boolean {
        return try {
            val pm = context.packageManager
            val installedInfo: PackageInfo? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(
                    context.packageName,
                    PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
                )
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
            } else {
                pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
            }

            val archiveInfo: PackageInfo? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageArchiveInfo(
                    apkFile.absolutePath,
                    PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
                )
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pm.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNING_CERTIFICATES)
            } else {
                pm.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNATURES)
            }

            val installedDigests = extractCertSha256Set(installedInfo)
            val archiveDigests = extractCertSha256Set(archiveInfo)
            if (installedDigests.isEmpty() || archiveDigests.isEmpty()) {
                true
            } else {
                installedDigests.any { it in archiveDigests }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Unable to compare APK signing certificates", e)
            true
        }
    }

    @Suppress("DEPRECATION")
    private fun extractCertSha256Set(info: PackageInfo?): Set<String> {
        if (info == null) return emptySet()
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signingInfo = info.signingInfo
            if (signingInfo != null) {
                if (signingInfo.hasMultipleSigners()) {
                    signingInfo.apkContentsSigners
                } else {
                    signingInfo.signingCertificateHistory
                }
            } else {
                info.signatures
            }
        } else {
            info.signatures
        } ?: return emptySet()

        val md = MessageDigest.getInstance("SHA-256")
        return signatures.map { sig ->
            md.digest(sig.toByteArray()).joinToString("") { "%02x".format(it) }
        }.toSet()
    }

    fun launchApkInstaller(context: Context, apkFile: File): Result<Unit> {
        return try {
            val contentUri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(installIntent)
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to launch APK installer", e)
            Result.failure(e)
        }
    }
}
