# PayTrack

Personal payroll, attendance calendar, and cloud backup app for Android (Jetpack Compose).

## Key Features
- **Configurable Payroll & Unlimited Payslips**: Customize company profile, salary structure, overtime rate/divisor, allowances, pay cycle start day, weekly off day, and absent deduction formula (`Basic ÷ Cycle Days`, `Basic ÷ 30`, `Gross ÷ Cycle Days`, `Gross ÷ 30`).
- **Attendance Calendar & BD Govt Holiday Sync**: Defaults to today's date and automatically syncs Bangladesh Government public holidays.
- **Cloud Backup & Restore**: Private per-user Google Sign-In and Cloud Firestore backup for config, payslips, and attendance logs.
- **GitHub Releases Auto-Updater**: Automatically checks `Fahim360/PayTrack` GitHub Releases on app launch when online, prompts users when a newer version is available, downloads the APK with live progress, and launches the Android installer.

## GitHub Actions Release Setup (One-Time)

Add these two repository secrets in **GitHub → Settings → Secrets and variables → Actions → New repository secret**:

1. **`GOOGLE_SERVICES_JSON`** — Full contents of `app/google-services.json` (required for Firebase Auth & Firestore).
2. **`DEBUG_KEYSTORE_BASE64`** — Full contents of `debug.keystore.base64` from the project root (required so every GitHub Release APK has the exact same SHA-1 certificate registered in Firebase for **Google Sign-In** AND allows **in-place app updates** without package conflicts).

### Publishing a New Release
Push any `v*` tag (e.g., `v1.0.2`). The workflow automatically stamps `versionName` and `versionCode` from the tag, signs `PayTrack.apk` with your official keystore, and publishes the GitHub Release.
