# ReconX — Mobile Security Assessment Toolkit

ReconX checks how well a website is protected and explains, in plain language, what to fix. It is a Flutter app with its own Express backend that runs **real, authorized, low-impact** security scans.

> For authorized testing only. Every scan requires the user to confirm permission, and everything beyond the first six modules requires proof of ownership.

## Features

- **131 checks in ten modules:** DNS and email security, TLS certificate, security headers, outdated software and known vulnerabilities, subdomains, leaked keys in page code, all pages, exposed files, API endpoints, rate limiting
- **Whole-site coverage:** reads up to 500 pages through links and the sitemap, and calls every documented read-only API endpoint
- **Live vulnerability data** from OSV, NVD, CISA KEV and EPSS
- **Bug bounty workspace:** programs with scope rules that are checked before every request, a scope checker, decisions and notes on findings, and report drafts
- **Live progress** streamed from the server while a scan runs
- **Score and grade** for the whole site and for each area
- **Findings** with evidence, an explanation, and fixes that can be copied
- **PDF report** and a read-only share link that expires after 7 days
- **Comparison** of two scans: new, fixed and still open
- **Ownership verification** through DNS or a file, and **daily or weekly monitoring** with notifications
- Accounts with email verification, password reset, two-factor sign-in, device list, activity log and account deletion
- **Plans** (Free, Pro, Business), API keys, signed webhooks and a script for build pipelines. No payment provider is connected yet.
- Loading, empty and error states on every screen

## Run

You need Flutter 3.47+ and Node.js 24+. Use one terminal for each part.

```bash
# 1. The API on http://localhost:4000
cd backend
npm install
npm start
```

```bash
# 2. The practice website (optional, for demonstrations)
cd backend
npm run lab
```

```bash
# 3. The app
flutter pub get
flutter run
```

The Android emulator finds the server by itself (`10.0.2.2`). For a real phone, set `HOST=0.0.0.0` in `backend/.env` and start the app with your computer's address:

```bash
flutter run --dart-define=API_URL=http://192.168.1.20:4000
```

### Practice website

`npm run lab` starts a small shop with intentional mistakes (`localhost:4100`) and its corrected version (`localhost:4101`). Both run only on your computer. In the app, choose *Insecure shop* or *Fixed shop* below the target field.

## Tests

```bash
flutter test             # 33 tests
cd backend && npm test   # 59 tests
```

## Project structure

```
lib/
  main.dart      start of the app, session-expired handling
  services/      all backend calls (recon_api, api_client, token_store, app_config)
  data/          models, shared state (app_store), validators, fixed texts
  screens/       one file per screen
  widgets/       reusable UI, including loading and error states
  theme/         colours, spacing, text styles
backend/         Express API, scan engine, practice website, tests
docs/            weekly lab documents
```

The API is described in [`backend/README.md`](backend/README.md). Weekly progress notes are in [`docs/`](docs/README.md).

## Before a public release

- Host the API with HTTPS and set `JWT_SECRET`, `DATA_KEY` and `SMTP_URL`. Release builds of the app do not allow plain HTTP.
- Build with the public address: `flutter build appbundle --release --dart-define=API_URL=https://your-server`
- Create your own upload keystore and `android/key.properties`. Both are git-ignored; never commit them.

The full list is in [`docs/week15/Remaining_Tasks.md`](docs/week15/Remaining_Tasks.md).

## Team

Munib Ahmad · Muhammad Asad · Hamid Ali — UET Peshawar, Mobile Application Development Lab.
