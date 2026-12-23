# Building the VELVORA Android APK

VELVORA ships as both:

1. **An installable Android Progressive Web App (PWA)** — install immediately from Chrome on Android with the custom VELVORA launcher icon, splash screen, standalone full-screen window, and offline interface caching.
2. **A native Android APK project (`android/`)** with a cloud **GitHub Actions** workflow so you can compile and download a real `.apk` directly from your Android phone browser (no desktop Android Studio required).

## Option 1 — Instant Install on Android (PWA)

1. Open your deployed VELVORA URL in **Google Chrome** on Android.
2. Tap **Install** in the VELVORA header (or Chrome menu → **Install app**).
3. The VELVORA launcher icon appears on your home screen and launches full-screen.

## Option 2 — Build a Native `.apk` from Your Phone (GitHub Actions)

1. Sync or push this project to a GitHub repository.
2. Open the repository in your mobile browser and tap **Actions**.
3. Select **Build VELVORA Android APK** → **Run workflow**.
4. Enter your deployed HTTPS VELVORA URL in the `velvora_app_url` input.
5. Wait ~2–3 minutes for the build to finish, then download the **`velvora-apk`** zip artifact.
6. Extract the APK file and tap it on your Android phone to install.

### Optional: Signed Release APK Secrets

To produce a signed release APK in GitHub Actions, generate a keystore once and add these repository **Secrets** under **Settings → Secrets and variables → Actions**:

- `VELVORA_KEYSTORE_BASE64`: Base64-encoded `.jks` keystore file
- `VELVORA_KEYSTORE_PASSWORD`: Keystore password
- `VELVORA_KEY_ALIAS`: Key alias
- `VELVORA_KEY_PASSWORD`: Key password

## Option 3 — Local Android Studio / Gradle Build

```bash
# 1. Edit android/app/src/main/res/values/strings.xml
#    Set velvora_app_url to your deployed HTTPS VELVORA server URL.

# 2. Build debug APK
cd android
gradle assembleDebug

# 3. Output location
# android/app/build/outputs/apk/debug/app-debug.apk
```

For a signed release APK:

```bash
export VELVORA_KEYSTORE_PATH=/path/to/velvora-release.jks
export VELVORA_KEYSTORE_PASSWORD=your_store_password
export VELVORA_KEY_ALIAS=velvora
export VELVORA_KEY_PASSWORD=your_key_password

cd android
gradle assembleRelease
```

## Optional Authorized OTP Providers

VELVORA includes built-in **RFC 6238 TOTP authenticator app** verification (Google Authenticator, Authy, 1Password) with zero external keys required.

To add email or SMS OTP delivery, configure these server environment variables (never commit real secrets):

- **Email (Resend):** `RESEND_API_KEY`, `OTP_EMAIL_FROM`
- **SMS (Twilio Verify):** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`
- **Encryption Key (32+ chars):** `VELVORA_ENCRYPTION_KEY`
