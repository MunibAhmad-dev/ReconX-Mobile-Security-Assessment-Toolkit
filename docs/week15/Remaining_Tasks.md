# ReconX — Tasks left before a public release

## Done since Week 14

- Email verification, password reset and change of password
- Database backup command (`npm run backup`)
- Live vulnerability data in place of the handwritten list
- Email alerts from monitoring

## Must do

| # | Task | Why |
|---|------|-----|
| 1 | Test the full flow on a real Android phone | So far the full flow was tested in the web build only |
| 2 | Put the API online with HTTPS | The release app refuses unencrypted connections. The `Dockerfile` has not been tested yet |
| 3 | Set `JWT_SECRET`, `DATA_KEY` and `SMTP_URL` on the server | The server does not start in production without a secret and an email service |
| 4 | Create the upload keystore and a signed release build | Required by Google Play |
| 5 | Privacy policy and terms of use | Required by Google Play and for selling the product |
| 6 | Connect a payment provider | Plans are changed by hand today (`npm run plan`). Google Play requires its own billing for digital goods sold inside the app |

## Later

| # | Task | Note |
|---|------|------|
| 7 | Admin panel | Users, plans and scans in one place |
| 8 | Push notifications | Alerts arrive in the app and by email |

## Known limits

- The scan checks a site from outside. It does not replace a full penetration test.
- Sites that build their pages with JavaScript show few links, so fewer pages are found.
- The API check needs an OpenAPI (Swagger) file in JSON format. Undocumented endpoints are not guessed.
- A scan that is running when the server restarts is marked as failed.

## Demonstration checklist

1. Start the API (`npm start`), the practice site (`npm run lab`) and the app.
2. Create an account and enter the code from `backend/data/outbox`.
3. Scan *Insecure shop* with *Turn on all* and show the live progress.
4. Open the *Pages* tab, then the finding *API answers without sign-in*.
5. Set a decision, write a bug report, export the PDF.
6. Scan *Fixed shop* and compare the two scans.
7. Stop the API and pull to refresh, to show the offline message and *Retry*.
