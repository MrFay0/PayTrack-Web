package com.example.paytrack.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.InstallMobile
import androidx.compose.material.icons.filled.NewReleases
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.paytrack.BuildConfig
import com.example.paytrack.data.AppUpdateState
import com.example.paytrack.data.GitHubReleaseInfo
import com.example.paytrack.ui.theme.JetBrainsMono
import java.util.Locale

@Composable
fun UpdateAvailableDialog(
    updateState: AppUpdateState,
    onDownloadAndInstall: (GitHubReleaseInfo) -> Unit,
    onInstallDownloadedApk: () -> Unit,
    onRetryCheck: () -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current

    when (updateState) {
        is AppUpdateState.UpdateAvailable -> {
            val release = updateState.release
            AlertDialog(
                onDismissRequest = onDismiss,
                icon = {
                    Icon(
                        imageVector = Icons.Default.NewReleases,
                        contentDescription = "Update Available",
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(32.dp)
                    )
                },
                title = {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = "New Version Available",
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "v${BuildConfig.VERSION_NAME} → ${release.tagName}",
                            fontFamily = JetBrainsMono,
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = release.releaseTitle,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        if (release.apkSizeBytes > 0L) {
                            Text(
                                text = "APK Package: ${release.apkFileName} (${formatBytesMb(release.apkSizeBytes)})",
                                fontFamily = JetBrainsMono,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 180.dp)
                        ) {
                            Text(
                                text = release.releaseNotes,
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier
                                    .verticalScroll(rememberScrollState())
                                    .padding(12.dp)
                            )
                        }
                    }
                },
                confirmButton = {
                    Button(
                        onClick = { onDownloadAndInstall(release) },
                        modifier = Modifier.testTag("update_download_install_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Download,
                            contentDescription = "Download and Install",
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "Download & Install",
                            modifier = Modifier.padding(start = 6.dp)
                        )
                    }
                },
                dismissButton = {
                    TextButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("update_later_button")
                    ) {
                        Text("Later")
                    }
                }
            )
        }

        is AppUpdateState.Downloading -> {
            val progressFraction = (updateState.progressPercent / 100f).coerceIn(0f, 1f)
            AlertDialog(
                onDismissRequest = { /* Keep visible while actively downloading */ },
                icon = {
                    Icon(
                        imageVector = Icons.Default.Download,
                        contentDescription = "Downloading Update",
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(32.dp)
                    )
                },
                title = {
                    Text(
                        text = "Downloading ${updateState.release.tagName}",
                        fontWeight = FontWeight.Bold
                    )
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Downloading APK directly from GitHub Releases. The Android installer will open automatically once complete.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        LinearProgressIndicator(
                            progress = { progressFraction },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(RoundedCornerShape(4.dp))
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "${updateState.progressPercent}%",
                                fontFamily = JetBrainsMono,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            val totalLabel = if (updateState.totalBytes > 0) {
                                "${formatBytesMb(updateState.downloadedBytes)} / ${formatBytesMb(updateState.totalBytes)}"
                            } else {
                                formatBytesMb(updateState.downloadedBytes)
                            }
                            Text(
                                text = totalLabel,
                                fontFamily = JetBrainsMono,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                },
                confirmButton = {
                    TextButton(onClick = onDismiss) {
                        Text("Hide")
                    }
                }
            )
        }

        is AppUpdateState.ReadyToInstall -> {
            AlertDialog(
                onDismissRequest = onDismiss,
                icon = {
                    Icon(
                        imageVector = if (updateState.needsUnknownSourcesPermission || updateState.signatureMismatch) {
                            Icons.Default.Security
                        } else {
                            Icons.Default.InstallMobile
                        },
                        contentDescription = "Install Update",
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(32.dp)
                    )
                },
                title = {
                    Text(
                        text = when {
                            updateState.signatureMismatch -> "Switch to Official GitHub Build"
                            updateState.needsUnknownSourcesPermission -> "Allow App Installs"
                            else -> "Ready to Install ${updateState.release.tagName}"
                        },
                        fontWeight = FontWeight.Bold
                    )
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = when {
                                updateState.signatureMismatch ->
                                    "This currently installed preview/test build uses a different signing key than the GitHub Release (${updateState.release.tagName}). Android blocks overwriting across different keys. Back up your data in the Cloud tab, uninstall this preview build once, and install ${updateState.release.tagName} from GitHub—all future GitHub updates will install automatically."
                                updateState.needsUnknownSourcesPermission ->
                                    "Download finished! Android requires you to allow PayTrack to install updates from GitHub. Tap below to enable 'Allow from this source' in Settings, then return and tap Install."
                                else ->
                                    "PayTrack ${updateState.release.tagName} has been downloaded and is ready to install."
                            },
                            style = MaterialTheme.typography.bodyMedium
                        )
                        if (updateState.signatureMismatch) {
                            OpenGitHubReleaseButton(
                                htmlUrl = updateState.release.htmlUrl,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                },
                confirmButton = {
                    if (updateState.signatureMismatch) {
                        TextButton(onClick = onDismiss) {
                            Text("Got It")
                        }
                    } else {
                        Button(
                            onClick = onInstallDownloadedApk,
                            modifier = Modifier.testTag("update_install_now_button")
                        ) {
                            Text(
                                if (updateState.needsUnknownSourcesPermission) {
                                    "Open Install Permission"
                                } else {
                                    "Install Now"
                                }
                            )
                        }
                    }
                },
                dismissButton = {
                    if (!updateState.signatureMismatch) {
                        TextButton(onClick = onDismiss) {
                            Text("Close")
                        }
                    }
                }
            )
        }

        is AppUpdateState.Error -> {
            AlertDialog(
                onDismissRequest = onDismiss,
                title = { Text("Update Error", fontWeight = FontWeight.Bold) },
                text = { Text(updateState.message, style = MaterialTheme.typography.bodyMedium) },
                confirmButton = {
                    Button(onClick = onRetryCheck) {
                        Text("Retry")
                    }
                },
                dismissButton = {
                    TextButton(onClick = onDismiss) {
                        Text("Dismiss")
                    }
                }
            )
        }

        else -> Unit
    }
}

@Composable
fun OpenGitHubReleaseButton(
    htmlUrl: String,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    OutlinedButton(
        onClick = {
            runCatching {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(htmlUrl)))
            }
        },
        modifier = modifier
    ) {
        Icon(
            imageVector = Icons.Default.OpenInNew,
            contentDescription = "Open GitHub Release",
            modifier = Modifier.size(16.dp)
        )
        Text("View on GitHub", modifier = Modifier.padding(start = 6.dp))
    }
}

private fun formatBytesMb(bytes: Long): String {
    val mb = bytes / (1024.0 * 1024.0)
    return String.format(Locale.US, "%.2f MB", mb)
}
