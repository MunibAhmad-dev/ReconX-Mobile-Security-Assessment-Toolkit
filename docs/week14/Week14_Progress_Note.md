# ReconX — Week 14 Backend Integration

**Course:** Mobile Application Development Lab — Lab Task 14
**Project:** ReconX — mobile security assessment app (authorized testing only)
**App version:** 2.0.0 (build 3)
**Backend:** our own REST API, built with Node.js and Express

| Deliverable (Lab 14)                           | Where                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------- |
| Updated source with real backend operations    | `source.zip` (Flutter app + `backend/`), or the full `reconx/` project |
| Successful data / authentication flow          | Section 3, screenshots `03` to `17`                              |
| Handled loading and error states               | Section 4, screenshots `01`, `02`, `18` (loading: `06`)          |
| Example of a PDF report made by the server     | `Sample_Scan_Report.pdf`                                         |
| Incomplete backend tasks for Week 15           | `Week15_Remaining_Tasks.md`                                      |

---

## 1. What changed this week

In Week 13 the app only showed sample data. In Week 14 **all sample data was removed**. Everything on screen now comes from our own server.

**Change of plan:** Week 13 planned Firebase. We built an Express API instead, because a security scan cannot run inside Firebase Authentication or Firestore. The scan needs a server that opens network connections, checks certificates and reports progress. With one server, accounts, scans and reports live in the same place.

| Week 13 (sample)                  | Week 14 (real)                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------ |
| Any email and password worked     | Accounts in a database, hashed passwords, sessions that survive an app restart |
| Timer that counted to 100 %       | A real scan on the server, with live progress                                   |
| Fixed score of 82                 | Score and grade calculated from what was found                                  |
| "PDF arrives in Week 14" message  | Real PDF report, and a read-only share link                                     |
| Compare used sample findings      | The server compares two real scans                                              |

New features: website ownership verification, automatic daily or weekly monitoring, notifications, activity log, ready-to-copy fixes, and account deletion (required by Google Play).

---

## 2. Architecture

```
Flutter app                               Express API (backend/)
-----------                               ---------------------
screens/        what the user sees        routes/      read request, send answer
data/app_store  shared app state          middleware/  login check, input validation
services/       recon_api, api_client --> services/    business rules
                HTTP + JSON               scanner/     the seven scan modules
                                          db.js        SQLite database
```

Backend calls are only in `lib/services/`:

- `recon_api.dart` has one clearly named method per operation: `signIn`, `startScan`, `watch`, `reportPdf` and so on.
- `api_client.dart` sends the request, adds the access token, renews it when it expires, and turns every failure into an `ApiException` with a short message.
- `token_store.dart` keeps the session token in encrypted storage (Android Keystore).

### The seven scan modules

| Module                    | What it checks                                         | Owner only |
| ------------------------- | ------------------------------------------------------ | ---------- |
| DNS & email security      | DNS records, SPF, DMARC, CAA                           |            |
| TLS certificate           | Expiry, trust, old protocol versions, HTTPS redirect   |            |
| Security headers          | CSP, HSTS, cookies, CORS                               |            |
| Technology & known issues | Software versions compared with known vulnerabilities  |            |
| Subdomain discovery       | Public certificate logs                                |            |
| Exposed files             | Public `.env`, Git and backup files                    | Yes        |
| Rate limiting             | Whether repeated requests are limited                  | Yes        |

### Safety and security

- Every scan needs the user's authorization, and the server checks it again.
- Private networks are refused, also after a redirect, so the server cannot be used to attack internal systems.
- At most 40 requests per scan, one scan at a time, 50 scans per day.
- "Owner only" modules need proof of ownership: a DNS record or a file on the website.
- Passwords are stored as scrypt hashes. No password or key is in the source code; server settings are read from environment variables.

---

## 3. Successful flow

Tested against the practice site that comes with the project (`npm run lab`). It is a small shop with intentional mistakes on port 4100, and the corrected version on port 4101. It runs only on our own computer, so the demonstration needs no internet and touches no real website.

1. Create an account. The server stores it and the dashboard opens.
2. Choose the insecure shop, confirm authorization, turn on all modules, start.
3. Progress arrives live from the server while the scan runs.
4. Result: **score 0, grade F, 14 findings**, using 19 requests.
5. Open a finding, copy the fix, mark it as reviewed. The server saves this.
6. Export the PDF report, or copy a share link.
7. Scan the corrected shop. Result: **score 100, grade A+**.
8. Compare both scans: all 14 findings are listed as resolved.

The screenshots were taken in the web build at phone size (390 × 844), connected to the running API.

| <img src="screenshots/03_Create_account.jpg" width="230"> | <img src="screenshots/04_Dashboard.jpg" width="230"> | <img src="screenshots/05_New_scan.jpg" width="230"> |
| :---: | :---: | :---: |
| 03 Create account | 04 Dashboard | 05 New scan |
| <img src="screenshots/06_Loading_state_in_button.jpg" width="230"> | <img src="screenshots/07_Live_scan_progress.jpg" width="230"> | <img src="screenshots/08_Live_activity_log.jpg" width="230"> |
| 06 Loading state in button | 07 Live scan progress | 08 Live activity log |
| <img src="screenshots/09_Results.jpg" width="230"> | <img src="screenshots/10_Finding_with_fix.jpg" width="230"> | <img src="screenshots/11_Report.jpg" width="230"> |
| 09 Results | 10 Finding with fix | 11 Report |
| <img src="screenshots/12_PDF_report.jpg" width="230"> | <img src="screenshots/13_Fixed_shop_results.jpg" width="230"> | <img src="screenshots/14_Compare_scans.jpg" width="230"> |
| 12 PDF report | 13 Fixed shop results | 14 Compare scans |
| <img src="screenshots/15_History.jpg" width="230"> | <img src="screenshots/16_Targets.jpg" width="230"> | <img src="screenshots/17_Activity_log.jpg" width="230"> |
| 15 History | 16 Targets | 17 Activity log |

---

## 4. Loading and error states

| Situation                          | What the user sees                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| Request is running                 | Spinner inside the button; further taps are ignored                            |
| List is loading                    | Shimmering placeholder cards                                                   |
| Wrong email or password            | "Email or password is incorrect."                                              |
| Server or internet not reachable   | "Cannot reach the ReconX server. Check your connection and try again." + Retry |
| Session expired                    | Returns to sign-in with a short explanation                                    |
| Owner-only module, not verified    | Explains why, with a button to verify the website                              |
| Connection lost during a scan      | The app reconnects by itself; the scan continues on the server                 |

How it works: the service throws an `ApiException`; the screen catches it, checks `mounted`, and shows the message. Example from `sign_in_screen.dart`:

```dart
try {
  await AppStore.signIn(email, _password.text);
} on ApiException catch (e) {
  if (mounted) {
    setState(() {
      _loading = false;
      _error = e;
    });
  }
  return;
}
if (!mounted) return;
```

| <img src="screenshots/01_Wrong_password.jpg" width="230"> | <img src="screenshots/02_Server_not_reachable.jpg" width="230"> | <img src="screenshots/18_Offline_with_retry.jpg" width="230"> |
| :---: | :---: | :---: |
| 01 Wrong password | 02 Server not reachable | 18 Offline with retry |

---

## 5. Tests

| Check                                   | Result                |
| --------------------------------------- | --------------------- |
| Backend tests (`npm test`)              | 17 of 17 pass         |
| Flutter tests (`flutter test`)          | 18 of 18 pass         |
| `flutter analyze`                       | No issues             |
| Full flow in the web build (390 × 844)  | Works                 |
| Android emulator                        | The APK builds, installs and starts. The full flow is **not tested on Android yet**, because the emulator on our computer crashed before sign-in |

The tests cover success and expected failures: wrong password, no connection, expired session, access to another user's data, private addresses, and layout on a small phone with large text.

---

## 6. How to run it

```bash
# Terminal 1: the API
cd reconx/backend
npm install
npm start

# Terminal 2: the practice site
cd reconx/backend
npm run lab

# Terminal 3: the app
cd reconx
flutter run
```

Node.js 24 or newer is needed. The Android emulator reaches the computer at `10.0.2.2` automatically. For a real phone, set `HOST=0.0.0.0` in `backend/.env` and run `flutter run --dart-define=API_URL=http://<computer-ip>:4000`.

---

## 7. Viva answers

1. **Which backend service or API does your project use?**
   Our own REST API, written with Node.js and Express. It uses a SQLite database, JWT access tokens, and server-sent events for live progress.
2. **Where is the backend request written?**
   In `lib/services/`. `recon_api.dart` has one method for each operation and `api_client.dart` sends it. Screens only call these methods; they contain no URLs or JSON.
3. **Why should a request not be placed inside `build()`?**
   Flutter can call `build()` many times, for example on every animation frame, when the keyboard opens or when the screen rotates. Each call would send the request again. When the answer arrives, `setState` runs `build()` again, which can create an endless loop. We send requests from `initState()` or from a button.
4. **How does the app show loading and errors?**
   A button shows a spinner and ignores more taps. Lists show placeholder cards. Errors are caught with `try/catch` and shown as one short sentence, with a *Retry* button where that helps.
5. **What backend work remains for Week 15?**
   Mainly putting the server online with HTTPS, then email verification, password reset and push notifications. The full list is in `Week15_Remaining_Tasks.md`.

---

## 8. Member contributions

> Fill this in before submitting.

| Member         | Contribution this week |
| -------------- | ---------------------- |
| Munib Ahmad    |                        |
| Muhammad Asad  |                        |
| Hamid Ali      |                        |
