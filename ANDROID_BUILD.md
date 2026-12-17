# Packaging Pitchly for Android (Google Play Store)

Pitchly is already packaged and synced with **Capacitor Android** (`android/` folder included) and upgraded for **Trusted Web Activity / PWABuilder** while sharing the exact same React + Firebase codebase.

---

## Path A: Build with Capacitor + Android Studio (Ready to Open)

The native `android/` project (`live.pitchly.app`), camera/location/notification permissions, Android hardware Back button handling, dynamic status bar theming, and native splash screen are already configured.

### Prerequisites on your computer
- **Node.js 20 or 22 LTS**
- **Android Studio** (latest stable, with Android SDK & JDK 17+)

### 1. Export & sync
Export/clone this project to your computer, then run:

```bash
npm install
npm run android:sync
```

> Run `npm run android:sync` anytime you update the web app code to refresh the Android bundle.

### 2. Configure Firebase Authentication for Android
In the Firebase Console (`pitchlink-c4df3`):
1. Go to **Authentication -> Settings -> Authorized domains** and add `localhost` (Capacitor serves bundled assets from `https://localhost`).
2. Under **Project Settings -> Your apps**, register Android app `live.pitchly.app` and add your debug and Google Play App Signing **SHA-1 / SHA-256** fingerprints.

### 3. Build & sign your `.aab` for Google Play
```bash
npm run android:open
```
In Android Studio:
1. Wait for Gradle sync to finish (Pitchly's adaptive launcher icons are already generated in `android/app/src/main/res/mipmap-*`).
2. Test on an emulator or physical Android device (booking flow, deposit screenshot upload, QR Gate Check-In, and maps).
3. Choose **Build -> Generate Signed App Bundle / APK -> Android App Bundle (.aab)** to upload to Google Play Console.

---

## Path B: Package with PWABuilder / Bubblewrap (TWA)

1. Deploy Pitchly to your live HTTPS domain (e.g., `https://pitchly.live`).
2. Enter your live URL on [pwabuilder.com](https://www.pwabuilder.com) and generate the Android **Google Play** package (`live.pitchly.app`).
3. Paste your Play App Signing **SHA-256 certificate fingerprint** into `public/.well-known/assetlinks.json` and redeploy so Pitchly launches full-screen without a browser bar.
