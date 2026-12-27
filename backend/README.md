# ReconX API

The Express backend of the ReconX app: accounts, authorized security scans with
live progress, bug bounty programs and reports, monitoring, plans, API keys and
webhooks.

## Run it

Needs Node.js 24 or newer. No database server is needed (SQLite is built in).

```bash
npm install
npm start        # API on http://localhost:4000
npm run lab      # practice websites on http://localhost:4100 and :4101
npm test         # 59 automated tests
```

Development works without any settings. For anything else copy `.env.example`
to `.env`. In production `JWT_SECRET` and `SMTP_URL` are required, and `.env` must
never be committed.

Without `SMTP_URL`, development emails (verification and password codes) are
written to `data/outbox` as text files.

```bash
npm run plan -- customer@example.com pro 30   # change a customer's plan
npm run backup                                # copy the live database safely
```

## Structure

```
src/
  server.js       starts the HTTP server and the monitor
  app.js          Express app: security headers, CORS, limits, routes
  config.js       all settings (from environment variables)
  db.js           SQLite tables and helpers
  middleware/     input validation, login check, error handler
  routes/         HTTP layer only: read the request, call a service, answer
  services/       business rules: users, scans, programs, reports, plans, webhooks
  scanner/        the scan engine, scope rules and ten modules
lab/              deliberately insecure practice site, and its fixed version
scripts/          admin commands: plan, backup
ci/               ready script for build pipelines
test/             node:test tests
```

A request travels `route → middleware → service → database / scanner`.

## Endpoints

All need `Authorization: Bearer <access token>` unless marked public. Errors
always look like `{"error": {"code", "message", "fields"}}`.

**Account**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Status (public) |
| POST | `/api/auth/register`, `/login`, `/login/2fa` | Create account, sign in, second step (public) |
| POST | `/api/auth/refresh`, `/logout` | Renew or end the session (needs the refresh token) |
| POST | `/api/auth/forgot`, `/reset` | Password reset with an emailed code (public) |
| GET, PATCH, DELETE | `/api/auth/me` | Read, change or delete the account |
| POST | `/api/auth/verify-email/send`, `/verify-email` | Send and check the email code |
| POST | `/api/auth/password` | Change the password |
| POST | `/api/auth/2fa/setup`, `/enable`, `/disable` | Two-factor sign-in |
| GET, DELETE | `/api/auth/sessions`, `/sessions/:id` | Signed-in devices |

**Assessments**

| Method | Path | Purpose |
|---|---|---|
| GET, POST, DELETE | `/api/scans` | List, start (`202`), clear |
| GET, DELETE | `/api/scans/:id` | One assessment |
| GET | `/api/scans/:id/events` | Live progress (server-sent events) |
| POST | `/api/scans/:id/stop` | Stop a running scan |
| PATCH | `/api/scans/:id/findings/:finding` | Decision, note, reviewed |
| GET | `/api/scans/:id/report.pdf`, `/findings.csv` | Downloads |
| GET | `/api/scans/:id/gate?fail_on=&min_score=` | Pass or fail for build pipelines |
| POST | `/api/scans/:id/share` | Read-only link, valid for 7 days |
| GET | `/api/scans/compare?base=&latest=` | New, fixed and remaining findings |
| GET | `/r/:token` | Shared report page (public) |

**Bug bounty**

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/api/programs` | Programs with their scope |
| GET, PUT, DELETE | `/api/programs/:id` | One program |
| POST | `/api/programs/:id/check` | Is this address in scope? |
| GET, POST | `/api/submissions` | Bug reports; POST writes a draft from a finding |
| GET, PATCH, DELETE | `/api/submissions/:id` | Edit the text, status, reference and reward |

**Workspace**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/dashboard`, `/activity`, `/plan` | Totals, activity log, plan and usage |
| GET | `/api/checks` | Every check the scanner can run |
| GET, POST | `/api/targets` | Saved websites |
| POST | `/api/targets/:id/verify` | Check the DNS record or file |
| PATCH, DELETE | `/api/targets/:id` | Monitoring interval / remove |
| GET, POST | `/api/notifications`, `/notifications/read` | Monitoring messages |
| GET, POST, DELETE | `/api/keys`, `/keys/:id` | API keys |
| GET, POST, DELETE | `/api/webhooks`, `/webhooks/:id` | Webhooks; `POST /:id/test` sends a test |

## Scan modules

Ten modules with 131 individual checks. `src/scanner/catalogue.js` builds the list
from the rules, and `GET /api/checks` returns it.

| Module | What it checks | Verified owner only |
|---|---|---|
| recon | DNS, SPF, DMARC, CAA, security.txt | |
| tls | Certificate, protocol versions, HTTPS redirect | |
| headers | CSP, HSTS, cookies, CORS, mixed content | |
| fingerprint | Software versions, live vulnerability data, end-of-support dates | |
| subdomains | Public certificate logs, abandoned names | |
| content | 28 kinds of leaked keys, source maps and unsafe forms in the page code | |
| pages | Every page found through links and the sitemap: error messages, folder listings, debug pages, leaked keys, missing headers | yes, or in a program |
| exposure | 28 well-known addresses of settings, key, Git, log and backup files | yes |
| apis | Every GET endpoint in the site's OpenAPI description | yes |
| rate | Whether repeated requests are limited | yes |

**All pages** reads up to 100 (Free), 300 (Pro) or 500 (Business) pages, at most
five per second. It respects `robots.txt`, waits when the server answers 429, and
stops when the site has trouble. The result says how many pages were left out.
Sites that build their pages with JavaScript show few links from outside.

**API endpoints** needs an OpenAPI or Swagger file in JSON format. It looks in the
usual places, or at the address given as `apiSpec`. Only documented GET endpoints
are called, exactly as documented and without signing in. POST, PUT, PATCH and
DELETE could change data, so they are listed but never called. Answers are not saved.

Vulnerability data comes from OSV.dev, NVD, CISA KEV, FIRST EPSS and
endoflife.date, cached for 24 hours. Only the software name and version are sent
there, never the website. `VULN_FEEDS=off` turns this off.

A dropped or slow connection is tried again (up to three times per request and 15
times per scan). If the network does not answer a DNS question, it is asked again
over HTTPS at dns.google, which then sees the domain name. Modules that could not
finish are named in the log, because the score is then incomplete.

## Bug bounty scope

A program lists what is in and out of scope as `host`, `*.host` or `host/path`.
Out-of-scope entries always win. The scope is checked before **every** request,
also after redirects. A program can set requests per second and an `X-…` header
that identifies the researcher. Automated scans need the program's permission,
which the user confirms, and a verified email address.

## API keys and build pipelines

Create a key in the app under *Settings → API & webhooks*. It is shown once; only
its hash is stored. Send it as `Authorization: Bearer rxk_…`. A key is either
`read` or `scan`, and can never change account, program, key or webhook settings.

`ci/reconx-scan.mjs` scans a site and fails the build when problems are found:

```bash
RECONX_URL=https://api.example.com RECONX_API_KEY=rxk_… \
  node ci/reconx-scan.mjs example.com --fail-on high --min-score 80
```

Exit codes: `0` passed, `1` problems found, `2` the scan could not run.

## Webhook signature

Each webhook request has the header `x-reconx-signature: t=<time>,v1=<signature>`.
The signature is HMAC-SHA256 of `<time>.<raw body>` with the webhook's secret.
Check it before trusting the message:

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

function isFromReconX(rawBody, header, secret) {
  const { t, v1 = '' } = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest();
  const given = Buffer.from(v1, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
```

Use the raw body, before any JSON parsing.

## Safety rules

- The user must confirm authorization for every scan.
- Only public addresses are scanned; private networks and cloud metadata
  addresses are refused, also after redirects.
- At most 45 requests per scan, plus the page, file and endpoint limits above.
  One scan at a time, 50 scans per day.
- Unusual requests need proof of ownership.
- Values found in cookies or exposed files are never stored.

## Security

- Passwords: scrypt with a random salt.
- Access tokens live 15 minutes. Refresh tokens work once; using an old one ends
  the session. Only their hashes are stored.
- Failed logins are limited to 10 per 15 minutes.
- Every query is parameterised and limited to the signed-in user.
- Two-factor and webhook secrets are encrypted with AES-256-GCM (`DATA_KEY`).
- Before a database upgrade the server keeps a copy, `reconx.db.before-vN`.
