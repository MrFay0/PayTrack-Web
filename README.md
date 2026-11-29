# PayTrack

Installable offline-first Web App (PWA) and Android companion app for tracking monthly salary, overtime, and attendance.

## Key Features
- **Account-Isolated Offline-First Storage**: Requires sign-in (Username/Email + Password, Google, or Apple) with clean per-account IndexedDB and localStorage caching—no shared defaults.
- **Overview Tab**: Uncluttered Current Month Net Pay hero card with a Detailed Breakdown drawer, single-line Monthly Net Pay trend chart (unlimited months), and saved monthly payslips.
- **Calendar Tab**: Defaults to today's date, supports unlimited months, logs Present / Absent / Off / Holiday / C-Off / Late and OT hours, includes offline Bangladesh Government public holidays, and saves months directly to Overview.
- **Config Tab**: Simple salary & pay-cycle setup (1st–End or 26th–25th, Auto ÷104 or custom OT rate, daily/monthly transport & food), Schedule Salary Change / Raise without altering past payslips, and collapsible optional settings.
- **Cloud Sync (Shared Web + Android Schema)**: Syncs private per-user config (`users/{uid}/config/default`), payslips (`users/{uid}/payslips/slip_{monthOrder}`), and daily attendance (`users/{uid}/attendance_days/day_{dateKey}`) to Cloud Firestore when online.

## Web PWA & GitHub Pages Deployment

The GitHub Pages workflow (`.github/workflows/deploy-pages.yml`) automatically deploys on every push to `main`.

### Required GitHub Actions Secrets
Add these secrets under **Repository → Settings → Secrets and variables → Actions** (do not commit `.env.local` or `firebase-applet-config.json`):

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_ID` (`ai-studio-android-paytrack-9932022d-82bd-46b0-b615-19bfc4d63a77` to share Firestore with Android, or leave blank for `(default)`)

### Firebase Authentication Setup
In Firebase Console (`gen-lang-client-0543804032`):
1. Enable **Email/Password**, **Google**, and **Apple** under **Authentication → Sign-in method**.
2. Add your deployment domain (e.g. `fahim360.github.io`) under **Authentication → Settings → Authorized domains**.

## Android App Release Setup (Optional)

Add these two repository secrets for `.github/workflows/release.yml`:
1. **`GOOGLE_SERVICES_JSON`** — Full contents of `app/google-services.json`.
2. **`DEBUG_KEYSTORE_BASE64`** — Base64-encoded keystore matching the SHA-1 registered in Firebase.

Push any `v*` tag (e.g. `v1.0.2`) to build and publish a signed GitHub Release APK.
