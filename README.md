# ReconX — Mobile Security Assessment Toolkit

A Flutter app for running **authorized**, low-impact security assessments of your own web targets. It checks DNS records, HTTP security headers and public technology indicators, and produces a clear report.

> ReconX is built for authorized testing only. Every scan requires the user to confirm they own the target or have written permission.

## Features

- Onboarding with an authorization (consent) gate, plus sign in / create account
- Dashboard with live stats and recent assessments
- New assessment form with validated target, consent and module selection
- Live scan view with animated radar, step progress and event log
- Results:
  - risk score
  - severity filter
  - Recon / Headers / Rate / Tech tabs
- Finding detail with evidence, recommendation, fix steps and *Mark as reviewed*
- Reports list and report view (PDF export UI)
- History with search, and comparison of two assessments
- Profile, Settings (haptics, motion, alerts) and a Legal & ethics page
- Polished dark UI:
  - graphite + blue palette
  - shared motion system (entrance, press, page transitions)
  - empty states and loading feedback everywhere

## Run

```bash
flutter pub get
flutter run            # Android emulator / device
flutter run -d chrome  # web
flutter test           # 9 widget + unit tests
```

Requires Flutter 3.47+ / Dart 3.13+.

## Project structure

```
lib/
  main.dart               entry point + theme
  theme/app_theme.dart    colours, spacing, radius, text styles, page transitions
  data/                   app_store (state), sample_data, validators
  widgets/                reusable UI (GlassCard, GradientButton, motion.dart, …)
  screens/                one file per screen
tool/make_icons.py        regenerates the app / store icons
store_assets/             Play Store icon (512 × 512)
```

## Status

- UI complete (Week 13).
- Backend (Firebase Auth, Firestore, Storage, scan API) is planned for Week 14.
- The app currently uses local sample data.

## Release notes (Play Store)

- Application id: `edu.uetpeshawar.reconx`, version `1.1.0+2`.
- Before `flutter build appbundle --release`, create your own upload keystore and `android/key.properties`. Both are git-ignored; never commit them.

## Team

Munib Ahmad · Muhammad Asad · Hamid Ali — UET Peshawar, Mobile Application Development Lab.
