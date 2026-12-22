# ReconX — Week 12 UI Checkpoint

**Course:** Mobile Application Development Lab — Lab Task 12
**Project:** ReconX — mobile security assessment app (authorized testing only)
**Design source:** _ReconX — Mobile UI Kit v2_ (HTML prototype, 9 screens)
**Flutter source:** `reconx/` (Flutter 3.47 / Dart 3.13)

---

## 1. What was completed this week

All nine screens from the approved design are built in Flutter with local sample data
(no Firebase/API code, as required for Week 12).

| #   | Screen                          | File                                     | How it is opened                                                           |
| --- | ------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------- |
| 01  | Splash / Launch                 | `lib/screens/splash_screen.dart`         | App start → auto `pushReplacement` to Onboarding after 2.6 s               |
| 02  | Onboarding (authorization gate) | `lib/screens/onboarding_screen.dart`     | Button unlocks only after the consent checkbox → `pushReplacement` to Home |
| 03  | Home dashboard                  | `lib/screens/home_screen.dart`           | Bottom nav tab 1                                                           |
| 04  | New assessment                  | `lib/screens/new_assessment_screen.dart` | Bottom nav tab 2, or `Navigator.push` from "Start Recon"                   |
| 05  | Live scan progress              | `lib/screens/live_scan_screen.dart`      | `push` from "Begin Assessment" (simulated progress, no network)            |
| 06  | Assessment results (4 tabs)     | `lib/screens/results_screen.dart`        | `push` from a history / recent item, or after a scan                       |
| 07  | Report view                     | `lib/screens/report_screen.dart`         | Bottom nav tab 4, or `push` from Results                                   |
| 08  | History (search works)          | `lib/screens/history_screen.dart`        | Bottom nav tab 3, or `push` from Settings                                  |
| 09  | Settings                        | `lib/screens/settings_screen.dart`       | `push` from the gear icon on Home                                          |

**Navigation tested:** every pushed screen has a back button and also works with the
system back button — no dead ends. Splash and Onboarding use `pushReplacement` so the
user cannot go back into them.

### Project structure

```
lib/
  main.dart                 app entry + theme
  theme/app_theme.dart      colours, spacing, radius, text styles (defined once)
  data/sample_data.dart     all sample data (replaced by backend in Week 14)
  widgets/                  reusable widgets
  screens/                  one file per screen + main_shell.dart (bottom nav)
```

### Reusable widgets (`lib/widgets/`)

| Widget                                                                                           | Used for                                                                       |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `GlassCard`                                                                                      | Every frosted card block (normal + hero variant)                               |
| `GradientButton`, `GhostButton`                                                                  | Primary and secondary / danger buttons                                         |
| `SeverityBadge`                                                                                  | PASS / HIGH / MEDIUM / LIVE pills (LIVE pulses)                                |
| `GlassInput`                                                                                     | Target-domain field and history search                                         |
| `ListItemCard`                                                                                   | Recent assessments, history rows, scan steps, header checks                    |
| `ModuleRow`, `GlowToggle`                                                                        | Scan modules and settings rows                                                 |
| `RadarView`                                                                                      | Animated radar on Splash and Live Scan                                         |
| `GradientProgressBar`, `ScoreRing`, `MiniLineChart`                                              | Progress, score and chart visuals                                              |
| `StatCard`                                                                                       | Dashboard stats with sparkline                                                 |
| `FloatingNavigation`                                                                             | Frosted bottom navigation bar                                                  |
| `PillTabs`                                                                                       | Recon / Headers / Rate / Tech tabs                                             |
| `ScreenHeader`, `SectionHeader`, `KeyValueRow`, `MonoText`, `Eyebrow`, `IconBox`, `ConsentCheck` | Shared layout pieces                                                           |
| `ScreenBody`                                                                                     | Common scrolling page layout (handles nav-bar spacing and back-button screens) |

### Checks done

- `flutter analyze` — no issues.
- `flutter test` — 3 widget tests pass (onboarding consent gate, open/close Settings, bottom-nav switching), run at phone size 390 × 844.
- Ran the app at 390 × 844 and went through every screen: no overflow, all text readable
  (the design's 8–10 px text was scaled up to about 10–14 dp for a real phone).

Screenshots: `screenshots/` (Splash, Onboarding, Home, Results, History).

---

## 2. Member contributions

> Replace the placeholder names/tasks with your group's actual split.

| Member       | Contribution this week                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| Munib Ahmad  | Theme and design tokens, reusable widgets, Home / New Assessment / Live Scan screens, navigation shell |
| Muhmaad asad | Results and Report screens, sample data                                                                |
| hamid ali 3  | History and Settings screens, testing on emulator, screenshots                                         |

---

## 3. Remaining UI work for Week 13

| #   | Screen / component                    | Notes                                                                                                       | Assigned to |
| --- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------- |
| 1   | **Light glass theme**                 | The Settings "Appearance" toggle works, but there is no light colour set yet (design has light-mode tokens) | Member 1    |
| 2   | **Compare assessments screen**        | "Compare selected" in History currently shows a message only                                                | Member 2    |
| 3   | **Finding detail screen**             | Tap a finding in the Report to see full evidence + recommendation                                           | Member 2    |
| 4   | **Severity filter on Results**        | Tapping a severity tile should filter the findings list                                                     | Member 3    |
| 5   | **Reports list**                      | The Reports tab shows the latest report only; needs a list of saved reports                                 | Member 3    |
| 6   | **Legal & ethics page**               | Currently a bottom sheet; turn it into a full screen                                                        | Member 1    |
| 7   | **Profile screen**                    | Open from the "MA" avatar on Home                                                                           | Member 2    |
| 8   | **Input validation and empty states** | Invalid URL message, "no history yet" and error states                                                      | Member 3    |
| 9   | **Motion setting**                    | "Motion effects" toggle should stop the radar animations                                                    | Member 1    |
| 10  | **Real device test**                  | Run on an Android emulator / phone and fix any spacing issues                                               | All         |

Backend (Firebase / real scanning) starts in Week 14 and replaces `data/sample_data.dart`.

---

## 4. Viva quick answers

1. **Which widgets build the opening screen?** `Scaffold` → `AppBackground` (gradient
   `Container` + `Stack`) → `SafeArea` → `Center` → `Column` holding `RadarView`
   (`Stack` + `RotationTransition` + `CustomPaint`), `BrandLogo` (`Text.rich`),
   `MonoText` and `GradientProgressBar` driven by an `AnimationController`.
2. **Why a reusable widget?** The same card, button and badge appear on all nine screens.
   One `GlassCard` / `GradientButton` keeps the look identical everywhere, and a style
   change only has to be made in one file.
3. **How does Navigator open the next screen?** `Navigator.of(context).push(MaterialPageRoute(builder: (_) => ResultsScreen(assessment: a)))`
   puts the new screen on top of the stack; `Navigator.pop` (back button) removes it.
   `pushReplacement` is used where going back should not be possible (Splash → Onboarding → Home).
4. **Why sample data this week?** So the UI can be built and tested without waiting for
   Firebase/API work. All data is in one file (`sample_data.dart`) that will be swapped for
   real data in Week 14 without changing the screens.
