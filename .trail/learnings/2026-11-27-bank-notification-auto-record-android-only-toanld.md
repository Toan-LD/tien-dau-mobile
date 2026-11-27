---
title: "Bank-notification auto-record: Android-only, Kotlin module in the app, shipped as an APK (2026-11-27)"
author: Toanld
date: 2026-11-27
branch: master
cost: { minutes: 1, tokens: 16359 }
touches:
  - CLAUDE.md
  - app.json
---

## Decided
- The owner now wants the bank-notification auto-record feature for Android only, built into the main app (a local Expo module in Kotlin with a NotificationListenerService), and wants to install a standalone APK instead of running the source from a PC. Nothing is built yet; the owner still has to choose the build path and name the bank/wallet apps to parse.
- A release APK carries the JavaScript bundle, so the PC is needed only to build, not to run. EAS profile for an installable APK: `{"build": {"preview": {"android": {"buildType": "apk"}}}}`, built with `eas build -p android --profile preview` (default output is AAB, which cannot be installed directly).
- Recommended build path: EAS cloud (it keeps the signing key, so later APKs install over the old one). Local alternative: `eas build -p android --local`, supported on Linux; this machine has JDK 17 and an Android SDK with NDK at ~/Android/Sdk (ANDROID_HOME is not set).
- Local module is created with `npx create-expo-module@latest --local`; it lands in `modules/<name>/` and needs `npx expo prebuild --clean`.

## Tried and ruled out
- Rust for this feature: Android delivers other apps' notifications only to a NotificationListenerService, which must be a Kotlin/Java class declared in the manifest. Rust could only sit behind it through JNI, for a few regexes; it adds NDK/cargo-ndk/JNI and still needs a development build.

## Watch out
- This drops the "Expo Go only" rule: the v1 spec and CLAUDE.md must be updated when the work starts.
- app.json has no `android.package` and there is no eas.json yet.
- EAS cloud builds do not see `.env.local` (gitignored, not uploaded): set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` with `eas env:set ... --visibility plaintext` and link the profile with `"environment"`.
- Not verified yet: free-plan EAS build limits (see expo.dev/pricing); whether JDK 17 is enough for RN 0.88 local builds; whether Expo Go can still run the rest of the app with the module loaded optionally; whether `tiendaumobile://` is already in Supabase's redirect allow list for the standalone APK; Android 13+ "restricted settings" step for notification access on a sideloaded APK.
