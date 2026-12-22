# ReconX — Week 13 Completed UI Package

**Course:** Mobile Application Development Lab — Lab Task 13
**Project:** ReconX — mobile security assessment app (authorized testing only)
**Flutter source:** `source/` in this folder (full project: `reconx/`, Flutter 3.47 / Dart 3.13)
**App version:** 1.1.0 (build 2)

| Deliverable (Lab 13 §5)                           | Where                                                                       |
| ------------------------------------------------- | --------------------------------------------------------------------------- |
| Updated Flutter source with the complete UI       | `source/lib`, `source/test`, `source/pubspec.yaml`                          |
| Screenshots of the full UI flow                   | `screenshots/01 … 25` (in flow order)                                       |
| Evidence of working form validation               | `screenshots/05, 06, 08, 19` + 4 automated tests (section 4)                |
| Backend-requirements list for Week 14             | `Week14_Backend_Requirements.md`                                            |

---

## 1. What was completed this week

### 1.1 All Week 12 "remaining UI" items are done

| #   | Week 12 plan item              | Status                                                                                      |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------- |
| 1   | Light glass theme              | **Dropped on purpose** (Lab 13 §8: "remove optional screens"). The app ships one polished dark theme; the Appearance row shows `DARK`. |
| 2   | Compare assessments screen     | Done — `compare_screen.dart` (form with validation, score change, new / resolved findings)  |
| 3   | Finding detail screen          | Done — `finding_detail_screen.dart` (evidence, recommendation, fix steps, *Mark as reviewed*) |
| 4   | Severity filter on Results     | Done — tap a tile to filter; *Clear filter*; empty state when a severity has no findings    |
| 5   | Reports list                   | Done — `reports_list_screen.dart` (summary + all saved reports)                             |
| 6   | Legal & ethics page            | Done — full screen `legal_screen.dart`                                                      |
| 7   | Profile screen                 | Done — `profile_screen.dart` (opens from the avatar on Home and from Settings)              |
| 8   | Input validation, empty states | Done — 4 validated forms, 5 empty states (sections 3 and 4)                                 |
| 9   | Motion setting                 | Done — *Motion effects* stops radar, shimmer, background and entrance animations            |
| 10  | Real device test               | Done — Android emulator (Android 17, API 37) and phone-size web build (390 × 844)               |

New screens added on top of the plan: **Sign in / Create account** (the app now has a login step before the dashboard).

### 1.2 Premium UI upgrade (ready for a Play Store release)

- **Professional palette:** graphite surfaces (`#0B0D12`, `#111318`) with one blue accent (`#3B82F6`). Status colours (green / amber / red) are used only for status. All colours stay in `lib/theme/app_theme.dart`.
- **Motion system** (`lib/widgets/motion.dart`), shared duration and curve tokens:
  - Staggered fade-and-rise entrance on every screen (`Reveal`, via `ScreenBody`).
  - Press-to-scale on every card and button (`Pressable`) and haptic tick on tap.
  - Numbers count up (`AnimatedCount`), sparkline bars grow, light sweep on primary buttons (`Shimmer`).
  - Rotating glow border on the Home hero card (`GlowBorder`).
  - Custom page transition for every route (fade + slide + depth scale), a sliding pill in the bottom navigation, and an animated tab switch.
  - Slow-moving aurora background.
  - Everything respects the *Motion effects* setting.
- **Splash** (3 s): radar scales in → logo rises with a light sweep → progress with status text.
- **Onboarding**: 3 swipeable pages (intro → how it works → consent) with *Skip*, page dots, and a consent card that turns green when confirmed.
- **Brand assets:** custom app icon (all Android densities + web/PWA + 512 px Play Store icon in `reconx/store_assets/`). The launch screen is dark (no white flash), the app label is "ReconX" and the id is `edu.uetpeshawar.reconx`.
- **Polish fixes found during testing:**
  - Correct plurals ("1 item" / "2 items").
  - "Reviewed" status is stored per assessment, so marking a finding in one scan does not mark it in another.
  - The "✕" glyph that rendered as a box was replaced.
  - Compare text no longer cut off.

### 1.3 Screens (16)

| #   | Screen                       | File                                | Opened by                                         |
| --- | ---------------------------- | ----------------------------------- | ------------------------------------------------- |
| 1   | Splash                       | `splash_screen.dart`                | App start (`pushReplacement` → Onboarding)        |
| 2   | Onboarding (3 pages)         | `onboarding_screen.dart`            | Splash (`pushReplacement` → Sign in)              |
| 3   | Sign in / Create account     | `sign_in_screen.dart`               | Onboarding, or after logout                       |
| 4   | Main shell (bottom nav)      | `main_shell.dart`                   | Sign in (`pushAndRemoveUntil`)                    |
| 5   | Home dashboard               | `home_screen.dart`                  | Tab 1                                             |
| 6   | New assessment               | `new_assessment_screen.dart`        | Tab 2, or *Start Recon* (push)                    |
| 7   | Live scan                    | `live_scan_screen.dart`             | *Begin Assessment* (push)                         |
| 8   | Results (4 tabs + filter)    | `results_screen.dart`               | *View Results*, or any history / recent item      |
| 9   | Finding detail               | `finding_detail_screen.dart`        | *View details* on a finding                       |
| 10  | Report                       | `report_screen.dart`                | Reports list or Results                           |
| 11  | Reports list                 | `reports_list_screen.dart`          | Tab 4                                             |
| 12  | History (search)             | `history_screen.dart`               | Tab 3, or Settings                                |
| 13  | Compare assessments          | `compare_screen.dart`               | *Choose Assessments* on History                   |
| 14  | Settings                     | `settings_screen.dart`              | Gear icon on Home                                 |
| 15  | Profile                      | `profile_screen.dart`               | Avatar on Home, or Settings                       |
| 16  | Legal & ethics               | `legal_screen.dart`                 | Settings, or the link on the consent page         |

---

## 2. Navigation map (no dead ends)

```
Splash ─replace─▶ Onboarding ─replace─▶ Sign in ─pushAndRemoveUntil─▶ Main shell

Main shell (bottom navigation)
├─ Home
│   ├─ Settings ─▶ Profile · Legal & ethics · History
│   ├─ Profile (avatar)
│   ├─ Start Recon ─▶ New assessment
│   └─ Recent item ─▶ Results
├─ Scan ─▶ Live scan ─replace─▶ Results ─▶ Finding detail
├─ History ─▶ Results · Compare
└─ Reports ─▶ Report ─▶ Finding detail

Sign out (Settings or Profile) ─▶ confirm dialog
   ─pushAndRemoveUntil─▶ Sign in   (back stack cleared)
```

- **App-bar back:** every pushed screen has a back arrow (`Navigator.pop`).
- **System back:**
  - Works on every pushed screen.
  - In the main shell, back on Scan / History / Reports returns to Home first (`PopScope`); back on Home leaves the app.
- **Logout:**
  - The confirmation dialog leads to `AppStore.signOut()`, then `pushAndRemoveUntil(SignIn, (r) => false)`.
  - The whole back stack is cleared, so Back after logout cannot reopen the dashboard (tested).
- **One-way screens:**
  - Splash and Onboarding use `pushReplacement`, so the user never goes "back" into them.
  - Live scan is replaced by Results, so Back from Results does not restart the scan.
- **Clear next actions:** every empty state has a button (e.g. *Start a scan*), and every form tells the user what to fix.

---

## 3. Forms and validation

All rules are in one file: `lib/data/validators.dart`. Each rule returns an error message, or `null` when the value is valid, which is the signature `TextFormField.validator` expects.

| Form            | Field(s)                                  | Rules → message                                                                                                    |
| --------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Sign in         | Email, Password                           | Required; email format → "Enter a valid email, e.g. name@example.com"; password ≥ 8 characters                     |
| Create account  | + Name, Confirm password                  | Name ≥ 2 characters; "Passwords do not match"                                                                      |
| New assessment  | Target, Authorization checkbox, Modules   | "Enter a target domain or URL"; "Enter a valid domain, e.g. example.com" (domain, URL, IPv4 or localhost allowed); "You must confirm authorization before scanning"; at least one module |
| Profile         | Name, Email (Organization optional)       | Same name / email rules                                                                                            |
| Compare         | Baseline, Compare-with                    | "Choose an assessment to compare"; "Choose two different assessments"                                              |

How it works:
- Each form uses `Form` + `GlobalKey<FormState>`; `_formKey.currentState!.validate()` runs **before** any state is changed. Empty data is never saved.
- Errors appear **under the field** (red border, red text), and a **SnackBar** summarises the problem ("Please fix the highlighted fields.").
- After the first failed submit, the form switches to `AutovalidateMode.onUserInteraction`, so each error disappears as soon as the user fixes it (screenshot 06).
- The consent checkbox is a `FormField<bool>`, so it validates like a text field and its card glows red when it is not ticked.

**Evidence:** screenshots `05` (empty sign-in), `06` (live re-check), `08` (new assessment: target + consent), `19` (profile name required), plus the widget tests below.

---

## 4. Empty states and feedback

| Where                           | Empty state                                                   | Action button            |
| ------------------------------- | ------------------------------------------------------------- | ------------------------ |
| Home → Recent assessments       | "No assessments yet"                                          | Start Recon              |
| History                         | "No saved assessments"                                        | Start a scan             |
| History search (no match)       | "No matches"                                                  | Clear search             |
| Reports                         | "No reports yet"                                              | Start an assessment      |
| Results → severity with 0 items | "No critical findings"                                        | Clear filter             |

Feedback on every action:
- **Buttons:**
  - Press-scale and haptic on every button.
  - Primary buttons show a spinner while busy (Sign in, Export PDF, Save).
  - *I Understand* and *Begin* stay disabled (faded) until their conditions are met.
- **SnackBars:**
  - "Signed in successfully."
  - "Assessment RX-0249 saved to history."
  - "… marked as reviewed."
  - "Profile saved."
  - "History cleared (5 assessments removed)."
  - "Signed out."
- **Confirmation dialogs** before destructive actions: *Clear history* and *Sign out*.

### Checks run

- `flutter analyze`: **No issues found.**
- `flutter test`: **9 / 9 pass**, run at phone size 390 × 844:
  - validator unit tests (×2)
  - onboarding → consent gate → sign in
  - sign-in validation and successful login
  - new-assessment validation, including live re-check
  - settings open / back
  - **system back on a tab returns to Home**
  - empty states on Home, History and Reports
  - severity filter and its empty state
- Full flow tested by hand on the Android emulator and the web build; screenshots `01–25`.

---

## 5. Member contributions

> Edit the split below if your group divided the work differently.

| Member         | Contribution this week                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Munib Ahmad    | Premium UI system (palette, motion, transitions), Splash / Onboarding / Sign in, navigation and logout, app icon |
| Muhammad Asad  | Results filter, Finding detail, Compare and Reports list screens, report sample data                           |
| Hamid Ali      | Validators and form validation, Profile, empty states, widget tests, emulator testing and screenshots          |

(Spelling of member names corrected from the Week 12 note.)

---

## 6. Viva quick answers (Lab 13 §7)

1. **What is the main user flow?**
   1. Splash, then Onboarding (consent), then Sign in.
   2. Home, then *Start Recon*.
   3. Enter an authorized target and choose modules, then *Begin*.
   4. Live scan, then Results (filter by severity), then Finding detail.
   5. The report is saved to Reports and History, where two scans can be compared.
   6. Sign out returns to Sign in with a cleared back stack.
2. **How do you validate a required field?**
   - Wrap the fields in a `Form` with a `GlobalKey<FormState>`.
   - Give each `TextFormField` a `validator`, e.g. `Validators.required`, which returns `'Email is required'` when the trimmed value is empty and `null` otherwise.
   - On submit, call `_formKey.currentState!.validate()`. If it returns false, Flutter shows the error under the field and we show a SnackBar and **stop**; nothing is saved.
   - After the first attempt, `AutovalidateMode.onUserInteraction` updates errors as the user types.
3. **What should an empty list display?**
   - Not a blank screen. Show an icon, a short title ("No saved assessments"), one sentence explaining why it is empty, and a button for the next step ("Start a scan").
   - Our `EmptyState` widget is reused on Home, History, Reports, search and the Results filter.
4. **Which screen will first use real backend data?**
   - **Sign in**: Firebase Authentication replaces `AppStore.signIn`.
   - Right after it, **Home and History** load the signed-in user's assessments from Cloud Firestore instead of `sample_data.dart`.
   - See `Week14_Backend_Requirements.md`.
