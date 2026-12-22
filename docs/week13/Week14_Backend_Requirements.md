# ReconX — Backend Requirements for Week 14

The UI is finished and reads and writes data in only **two places**:

- `lib/data/app_store.dart`: app state (user, assessments, reviewed findings, motion setting)
- `lib/data/sample_data.dart`: sample content

Week 14 replaces the bodies of these methods with backend calls. **No screen needs to be redesigned.**

**Chosen stack:**
- **Firebase Authentication** (email + password)
- **Cloud Firestore**, for user data
- **Firebase Storage**, for exported PDF reports
- A small **scan API** (Cloud Functions / small server) that runs the *passive, rate-limited* checks. The phone itself does not scan.

---

## 1. Backend operations needed (per screen)

| Priority | Screen                 | Operation                          | Backend call                                                                        | Replaces                         |
| -------- | ---------------------- | ---------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------- |
| **1**    | Sign in                | Sign in                            | `FirebaseAuth.signInWithEmailAndPassword`                                           | `AppStore.signIn`                |
| **1**    | Create account         | Register + create profile          | `createUserWithEmailAndPassword`, then `users/{uid}` set                            | `AppStore.signIn(name:)`         |
| 1        | Splash                 | Keep user signed in                | `FirebaseAuth.authStateChanges()` → skip to Home if already signed in               | always → Onboarding              |
| 1        | Settings / Profile     | Sign out                           | `FirebaseAuth.signOut()`                                                            | `AppStore.signOut`               |
| **2**    | Home, History, Reports | List my assessments (newest first) | Firestore stream `users/{uid}/assessments` `orderBy(createdAt, desc)`               | `AppStore.assessments`           |
| 2        | Home                   | Dashboard stats                    | Computed from the same stream (count, findings to review, best score)               | sample stats                     |
| 2        | Profile                | Read / update profile              | `users/{uid}` get / update                                                          | `AppStore.updateProfile`         |
| 3        | New assessment         | Start a scan                       | `POST /scans {target, modules}`, which returns `scanId`                             | local simulated scan             |
| 3        | Live scan              | Live progress + log                | Firestore listener on `users/{uid}/assessments/{scanId}` (`status`, `progress`, `log`) | timer-driven sample steps        |
| 3        | Live scan              | Stop assessment                    | `POST /scans/{scanId}/stop`                                                         | `Navigator.pop` only             |
| 3        | Results / Finding      | Read findings                      | `users/{uid}/assessments/{id}/findings`                                             | `SampleData.findings`            |
| 3        | Finding detail         | Mark reviewed / undo               | update `findings/{fid}.reviewed = true/false`                                       | `AppStore.toggleReviewed`        |
| 4        | Report                 | Export PDF                         | Function builds PDF, then Storage `reports/{uid}/{id}.pdf`, then a download URL      | loading SnackBar only            |
| 4        | Report                 | Share link                         | Signed Storage URL, copied to clipboard                                             | sample SnackBar                  |
| 4        | Compare                | Compare two scans                  | Read both findings lists and diff on the phone (no new endpoint)                    | same logic, sample data          |
| 4        | Settings               | Clear history                      | Batch delete `assessments` (+ findings, + PDFs)                                     | `AppStore.clearHistory`          |
| 4        | Settings               | Save preferences                   | `users/{uid}.settings {haptics, motion, alerts}`                                    | in-memory only                   |
| 5        | Settings               | Scan-complete alerts               | Firebase Cloud Messaging push when `status == complete`                             | toggle only                      |

---

## 2. Firestore data model

```
users/{uid}
  name: string            email: string          organization: string
  createdAt: timestamp    settings: { haptics: bool, motion: bool, alerts: bool }

users/{uid}/assessments/{assessmentId}         // e.g. "RX-0249"
  target: string          modules: [string]      status: "running" | "complete" | "stopped" | "failed"
  progress: number 0–100  score: number 0–100    createdAt: timestamp
  counts: { critical, high, medium, low }        log: [{ time, message, done }]
  reportPath: string?     // Storage path of the exported PDF

users/{uid}/assessments/{assessmentId}/findings/{findingId}
  title, severity, evidence, recommendation, detail, affected: string
  verifySteps: [string]   reviewed: bool         reviewedAt: timestamp?
```

These fields match the classes already in `sample_data.dart`: `UserProfile`, `Assessment`, `Finding` and `LogEntry`. Week 14 adds `fromMap` / `toMap` to each class.

## 3. Security rules (minimum)

```
match /users/{uid}/{document=**} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```

- **Firestore:** each user can only read and write their own data.
- **Storage:** the same rule applies under `reports/{uid}/`.
- **Scan API:**
  - Verifies the Firebase ID token.
  - Checks that `authorized == true` was sent from the consent checkbox.
  - Applies the request limit shown in Settings (max 10 requests per target, conservative rate).

## 4. Error, loading and empty handling (UI already prepared)

| Situation                         | UI already in place                                         |
| --------------------------------- | ----------------------------------------------------------- |
| Request in progress               | Button spinner (`GradientButton.loading`)                   |
| Wrong password / no network       | SnackBar via `showPrototypeMessage` (switch text to the Firebase error) |
| No documents returned             | `EmptyState` widgets on Home, History, Reports, Results     |
| Invalid input                     | Validators run **before** any backend call                  |

## 5. Week 14 task order

1. Add `firebase_core`, `firebase_auth` and `cloud_firestore`, then run `flutterfire configure`.
   - Each member downloads their own `google-services.json`; it is git-ignored.
2. **Sign in / Create account / Sign out** with Firebase Auth. Keep the user signed in from Splash.
3. **Home + History + Reports** read the assessments stream.
4. Profile read / update; settings saved to `users/{uid}`.
5. Scan API + live progress listener; findings and *Mark as reviewed*.
6. PDF export to Storage; Clear history; push alerts.

**First screen with real backend data: Sign in.** Home and History follow immediately after.
