# ReconX API

The Express backend of the ReconX app: accounts, authorized security scans with
live progress, ownership checks, monitoring and reports.

## Run it

Needs Node.js 24 or newer. No database server is needed (SQLite is built in).

```bash
npm install
npm start        # API on http://localhost:4000
npm run lab      # practice websites on http://localhost:4100 and :4101
npm test         # 17 automated tests
```

Development works without any settings. For anything else copy `.env.example`
to `.env`. In production `JWT_SECRET` is required, and `.env` must never be committed.

## Structure

```
src/
  server.js       starts the HTTP server and the monitor
  app.js          Express app: security headers, CORS, limits, routes
  config.js       all settings (from environment variables)
  db.js           SQLite tables and helpers
  middleware/     input validation, login check, error handler
  routes/         HTTP layer only: read the request, call a service, answer
  services/       business rules: users, tokens, scans, targets, monitor, reports
  scanner/        the scan engine and its seven modules
lab/              deliberately insecure practice site, and its fixed version
test/             node:test tests
```

A request travels `route → middleware → service → database / scanner`.

## Endpoints

All need `Authorization: Bearer <access token>` unless marked public. Errors
always look like `{"error": {"code", "message", "fields"}}`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Status (public) |
| POST | `/api/auth/register`, `/login` | Create account / sign in (public) |
| POST | `/api/auth/refresh`, `/logout` | Renew or end the session (public, needs refresh token) |
| GET, PATCH, DELETE | `/api/auth/me` | Read, change or delete the account |
| GET, POST, DELETE | `/api/scans` | List, start (`202`), clear |
| GET, DELETE | `/api/scans/:id` | One assessment |
| GET | `/api/scans/:id/events` | Live progress (server-sent events) |
| POST | `/api/scans/:id/stop` | Stop a running scan |
| PATCH | `/api/scans/:id/findings/:finding` | Mark as reviewed |
| GET | `/api/scans/:id/report.pdf` | PDF report |
| POST | `/api/scans/:id/share` | Read-only link, valid for 7 days |
| GET | `/api/scans/compare?base=&latest=` | New, fixed and remaining findings |
| GET | `/api/dashboard` | Totals, trend, open findings |
| GET, POST | `/api/targets` | Saved websites |
| POST | `/api/targets/:id/verify` | Check the DNS record or file |
| PATCH, DELETE | `/api/targets/:id` | Monitoring interval / remove |
| GET, POST | `/api/notifications`, `/read` | Monitoring messages |
| GET | `/api/activity` | Activity log |
| GET | `/r/:token` | Shared report page (public) |

## Scan modules

| Module | What it checks | Verified owner only |
|---|---|---|
| recon | DNS, SPF, DMARC, CAA, security.txt | |
| tls | Certificate, protocol versions, HTTPS redirect | |
| headers | CSP, HSTS, cookies, CORS, mixed content | |
| fingerprint | Software versions and known vulnerabilities | |
| subdomains | Public certificate logs | |
| exposure | Public `.env`, Git and backup files | yes |
| rate | Whether repeated requests are limited | yes |

## Safety rules

- The user must confirm authorization for every scan.
- Only public addresses are scanned; private networks and cloud metadata
  addresses are refused, also after redirects.
- At most 40 requests per scan, one scan at a time, 50 scans per day.
- Unusual requests need proof of ownership.
- Values found in cookies or exposed files are never stored.

## Security

- Passwords: scrypt with a random salt.
- Access tokens live 15 minutes. Refresh tokens work once; using an old one ends
  the session. Only their hashes are stored.
- Failed logins are limited to 10 per 15 minutes.
- Every query is parameterised and limited to the signed-in user.
