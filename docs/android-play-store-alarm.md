# Synthycon Care — Android Play Store Wrapper (Erly-Style Lock-Screen Alarm)

This repo includes [capacitor.config.ts](../capacitor.config.ts) configured to load the mobile-first `/patient` Care Pass (`com.synthycon.care`).

## Local Android Build Steps
1. Install Capacitor CLI & Android platform locally (kept outside Vercel web dependencies):
   ```bash
   npm install -D @capacitor/cli @capacitor/core @capacitor/android
   npx cap add android
   ```
2. Add native exact-alarm permissions in `android/app/src/main/AndroidManifest.xml`:
   - `android.permission.SCHEDULE_EXACT_ALARM`
   - `android.permission.USE_FULL_SCREEN_INTENT`
   - `android.permission.WAKE_LOCK`
3. Trigger `/patient?mission=1` via `FullScreenIntent` from a native Android `BroadcastReceiver` bound to `AlarmManager.setAlarmClock(...)`, so the Erly-style wake-up mission rings over the lock screen even when the app is closed.
4. Build signed AAB in Android Studio (`Build -> Generate Signed Bundle / APK`) for Google Play Console upload.
