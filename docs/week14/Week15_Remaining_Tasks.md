# ReconX — Backend tasks remaining for Week 15

The full flow works in the web build on one computer. These tasks are left before a public release.

## Must do

| # | Task | Why |
|---|------|-----|
| 1 | Put the API online with HTTPS | The release app refuses unencrypted connections. A `Dockerfile` is ready but has not been tested yet. |
| 2 | Set `JWT_SECRET` on the server and build the app with `API_URL` | The production server does not start without a secret. |
| 3 | Test the full flow on a real Android phone | So far tested in the web build only. The Android app builds, installs and starts, but the emulator crashed before sign-in. |
| 4 | Create the upload keystore and a signed release build | Required by Google Play. |
| 5 | Privacy policy page | Required by Google Play, because the app stores accounts. |

## Should do

| # | Task | Note |
|---|------|------|
| 6 | Email verification and password reset | Needs an email service. Today a forgotten password cannot be reset. |
| 7 | Push notifications | Monitoring messages appear only inside the app. |
| 8 | Change password in the app | |
| 9 | Automatic database backup | SQLite is one file, so a daily copy is enough at this size. |

## Known limits

- The list of vulnerable software versions is small and written by hand. A live source such as the NVD could replace it.
- Subdomain discovery depends on public certificate logs, which are sometimes slow or unavailable.
- A scan that is running when the server restarts is marked as failed.
- The scan checks configuration. It does not replace a full penetration test.

## Demonstration checklist

1. Start the API (`npm start`), the practice site (`npm run lab`) and the app.
2. Show one failure: sign in with a wrong password.
3. Create an account.
4. Scan *Insecure shop* with all modules and show the live progress.
5. Open a critical finding, show the fix, export the PDF.
6. Scan *Fixed shop* and compare the two scans.
7. Stop the API and pull to refresh, to show the offline message and *Retry*.
