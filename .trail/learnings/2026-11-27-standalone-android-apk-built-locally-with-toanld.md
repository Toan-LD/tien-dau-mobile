---
title: "Standalone Android APK built locally with Gradle (no EAS, no Expo Go)"
author: Toanld
date: 2026-11-27
branch: master
cost: { minutes: 16, tokens: 74066 }
touches:
  - CLAUDE.md
  - app.json
  - docs/setup.md
  - package.json
  - android/app/build/outputs/apk/release/app-release.apk
---

## Decided
- The owner wants to use the app daily without running Expo on the PC; bank-notification reading is postponed. The daily-use copy is a release APK built on this machine: `npx expo prebuild --platform android` (once, or after app.json changes) then `npm run build:apk` (`./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a`, ANDROID_HOME defaults to ~/Android/Sdk). Output: android/app/build/outputs/apk/release/app-release.apk.
- EAS was not used: no Expo account is logged in on this machine, and a local build uploads nothing. JDK 17 + SDK platforms 36/37 + NDK were enough for SDK 58 / RN 0.88 (Gradle 9.4.1 downloads itself).
- `android.package` is `com.toanld.tiendau`; `/android` and `/ios` are gitignored (Continuous Native Generation). Development still happens in Expo Go.
- Measured here: first build 10m30s (4 chip types, 105 MB); rebuild with only the JS re-bundled and arm64 only: 39 s, 38 MB.
- The release bundle picks up `EXPO_PUBLIC_*` from `.env.local` at build time (checked: the Supabase host is inside the bundle in the APK).

## Tried and ruled out
- Keeping `"android": "expo start --android"` in package.json: `expo prebuild` rewrites exactly that string to `expo run:android` and re-serialises the whole file with 2-space indent, which then fails Prettier. The scripts now already say `expo run:android` / `expo run:ios`, so prebuild leaves package.json alone.
- Building all four chip types: x86/x86_64 are only for emulators and tripled the APK size.

## Watch out
- The release APK is signed with the template debug keystore (`signingConfigs.debug` in the generated build.gradle). Fine for the owner's own phone, not for Play or sharing; a real keystore needs a config plugin or EAS because android/ is regenerated.
- Not verified on a phone yet: installing the APK and Google login through `tiendaumobile://auth/callback` (needs `tiendaumobile://**` in Supabase Redirect URLs).
- `npx expo prebuild` recreates android/ by default (there is a `--no-clean` flag), so the next Gradle build is slow again.
- A background Gradle build dies if the Claude session ends; the scratchpad log went with it.
