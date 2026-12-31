# CornerMan — Boxing Trainer V1.0

An offline Android boxing timer from D-MF-Rick Studios. The app uses an Android Java activity with a bundled, mobile-first HTML/CSS/JavaScript interface. It does not require an account, network access, or paid APIs.

## Features
- Training presets: starter rounds, classic boxing and shadowboxing.
- Custom settings: 1–12 rounds, 30 seconds to 5 minutes work time, 0–2 minutes rest, optional preparation countdown.
- Start, pause, resume, skip, reset, and end a workout.
- Round sounds, ten-second warning, optional system text-to-speech announcements.
- Keep-screen-awake switch while running.
- Local workout history and completed-round/work-time totals.
- Custom CornerMan launcher icon.

The app pauses when sent to the background or when the device screen is turned off. Keep the app open while training. Voice cues require an available English system text-to-speech engine/voice. Sound cues still work without a voice engine.

## Build on GitHub (free workflow)
1. Create a new GitHub repository, for example `CornerMan-Boxing-Trainer`.
2. Extract this ZIP. Upload the **contents** of this folder to the root of the repo, including the hidden `.github` folder. Ensure `app/`, `settings.gradle`, `build.gradle`, and `.github/workflows/build-android.yml` are all at the repo root.
3. Open the repository's **Actions** tab. Select **Build CornerMan Android APK** and run the workflow on the default branch (or wait for the push-triggered run). If Actions is disabled, enable it.
4. After a successful run, open the run summary and download the `CornerMan-V1.0-Android-APK` artifact. Extract the APK, then install on your Android device. Android may ask permission to install from your browser/file manager.
5. To update an installed app later, use the same application ID and signing key and increase versionCode. GitHub's ephemeral debug key may change between builds; a persistent release key will be needed for reliable upgrades and Google Play distribution.

This debug APK workflow is for testing, not a signed Google Play release. Standard GitHub Actions usage limits apply.

## Local Android build
JDK 17, Gradle 8.9, Android SDK platform 35/build tools 35.0.0:
```sh
gradle :app:assembleDebug
```

## Browser preview
Open `app/src/main/assets/index.html` in Chromium or serve the assets folder with a local HTTP server. Native voice, tones and screen-awake integration are only fully available in the Android wrapper; browser audio support varies.

## Next versions
- V1.1: Boxing technique academy and drills
- V1.2: Randomized voice-coached punching and defensive combinations
- V1.3: Fighter style academy
- V1.4: Custom equipment-based workouts
- V1.5: Fight camp programs, progress improvements

## Validation
Run the dependency-free timer logic test with Node:
```sh
node tests/timer.test.cjs
```
The test simulates the DOM, clock, preferences, storage and device bridge. It checks the timer lifecycle and session persistence; it does not replace Android device testing.
