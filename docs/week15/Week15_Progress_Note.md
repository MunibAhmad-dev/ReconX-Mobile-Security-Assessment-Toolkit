# ReconX — Week 15 Complete Product

**Course:** Mobile Application Development Lab
**Project:** ReconX — mobile security assessment app (authorized testing only)
**App version:** 3.0.0 (build 4)
**Backend:** our own REST API, built with Node.js and Express

| Deliverable                                  | Where                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| Updated source (app and backend)             | `source.zip` (Flutter app + `backend/`), or the full `reconx/` project |
| New features, working with the real backend  | Section 3, screenshots `01` to `17`                                    |
| Tests                                        | Section 5                                                              |
| Example of a PDF report made by the server   | `Sample_Scan_Report.pdf`                                               |
| Tasks left before a public release           | `Remaining_Tasks.md`                                                   |

---

## 1. What changed this week

Week 14 connected the app to a real backend. In Week 15 the app became a complete product: a user can sign up, prove who they are, scan a whole website, work on the findings and write reports.

| Week 14                                     | Week 15                                                                             |
| ------------------------------------------- | ----------------------------------------------------------------------------------- |
| 7 scan modules                              | 10 modules with 131 checks. The app shows the full list                             |
| Only the start page was read                | Every page found through links and the sitemap, up to 500                           |
| The site's API was not checked              | Every documented read-only API endpoint is called                                   |
| Small, handwritten list of vulnerabilities  | Live data from OSV, NVD, CISA KEV and EPSS                                          |
| A forgotten password could not be reset     | Email verification, password reset, two-factor sign-in, list of signed-in devices   |
| A finding could only be marked as reviewed  | Decisions (confirmed, fixed, false positive and so on) and notes, kept in later scans |
| —                                           | Bug bounty programs with scope rules, and report drafts                             |
| —                                           | Plans with limits, API keys, webhooks, and a script for build pipelines             |

---

## 2. Architecture

```
Flutter app                               Express API (backend/)
-----------                               ---------------------
screens/        what the user sees        routes/      read request, send answer
data/app_store  shared app state          middleware/  login check, input validation
services/       recon_api, api_client --> services/    business rules, plans, programs
                HTTP + JSON               scanner/     ten modules, rules, scope
                                          db.js        SQLite, with safe upgrades
```

### The ten scan modules

| Module                    | What it checks                                                | Checks | Who can run it     |
| ------------------------- | ------------------------------------------------------------- | ------ | ------------------ |
| DNS & email security      | SPF, DMARC, MTA-STS, CAA, name servers, security contact      | 16     | Everyone           |
| TLS certificate           | Expiry, trust, name, key, signature, old versions, redirect   | 11     | Everyone           |
| Security headers          | CSP, HSTS, cookies, CORS, caching, debug headers              | 21     | Everyone           |
| Technology & known issues | Software versions, known vulnerabilities, end of support      | 4      | Everyone           |
| Subdomain discovery       | Public certificate logs, abandoned names                      | 2      | Everyone           |
| Page code & secrets       | 28 kinds of leaked keys, source maps, unsafe forms            | 33     | Everyone           |
| All pages                 | Errors, folder listings, debug pages and leaks on every page  | 11     | Owner or program   |
| Exposed files             | Public settings, key, Git, log and backup files               | 28     | Owner              |
| API endpoints             | Missing sign-in, error details, CORS                          | 4      | Owner              |
| Rate limiting             | Whether repeated requests are limited                         | 1      | Owner              |

The number of checks is counted from the code (`backend/src/scanner/catalogue.js`), and a test makes sure that no rule is missing or counted twice.

### Safety

- Everything after the first six modules needs proof that the user owns the website. *All pages* also runs inside a bug bounty program that allows automated scanning.
- Reading pages is limited to five requests per second and to the plan (100, 300 or 500 pages). It respects `robots.txt` and stops when the site has trouble.
- API check: only GET endpoints are called. POST, PUT, PATCH and DELETE could change data, so they are listed but never called.
- The scope of a program is checked before every request. "Out of scope" always wins.
- Found secrets and API answers are never saved.

---

## 3. Successful flow

Tested with the practice site that comes with the project (`npm run lab`): a small shop with intentional mistakes and more than 100 pages on port 4100, and its corrected version on port 4101. It runs only on our own computer.

1. Create an account, enter the code from the email, choose the purpose and accept the rules.
2. Add a bug bounty program with its scope, and check an address against it.
3. Scan the insecure shop with all modules. Result: **score 0, grade F, 22 findings**. 100 of 127 pages were read (the limit of the Free plan) and 5 of 9 API endpoints were called. The other four could change data or have no example value.
4. Open the finding "API answers without sign-in", set a decision, add a note.
5. Turn the finding into a report draft. The server lists what is still missing.
6. Scan the corrected shop. Result: **score 100, grade A+, no findings**.

The screenshots were taken in the web build at phone size (390 × 844), connected to the running API.

| <img src="screenshots/01_Home.jpg" width="230"> | <img src="screenshots/02_Verify_email.jpg" width="230"> | <img src="screenshots/03_Purpose_and_rules.jpg" width="230"> |
| :---: | :---: | :---: |
| 01 Home | 02 Verify email | 03 Purpose and rules |
| <img src="screenshots/04_List_of_131_checks.jpg" width="230"> | <img src="screenshots/05_Ten_modules.jpg" width="230"> | <img src="screenshots/06_Owner_only_modules.jpg" width="230"> |
| 04 List of 131 checks | 05 Ten modules | 06 Owner only modules |
| <img src="screenshots/07_Live_scan.jpg" width="230"> | <img src="screenshots/08_Results_insecure_shop.jpg" width="230"> | <img src="screenshots/09_All_pages.jpg" width="230"> |
| 07 Live scan | 08 Results insecure shop | 09 All pages |
| <img src="screenshots/10_API_endpoints.jpg" width="230"> | <img src="screenshots/11_Decision_and_note.jpg" width="230"> | <img src="screenshots/12_Bug_report_draft.jpg" width="230"> |
| 10 API endpoints | 11 Decision and note | 12 Bug report draft |
| <img src="screenshots/13_Bug_reports.jpg" width="230"> | <img src="screenshots/14_Scope_check.jpg" width="230"> | <img src="screenshots/15_Results_fixed_shop.jpg" width="230"> |
| 13 Bug reports | 14 Scope check | 15 Results fixed shop |
| <img src="screenshots/16_Security.jpg" width="230"> | <img src="screenshots/17_Plans.jpg" width="230"> |  |
| 16 Security | 17 Plans |  |

---

## 4. A bug that the tests found

After the list of modules grew, *Begin Assessment* did nothing on a small phone. Flutter's `ListView` removes parts that are far out of view, so the form at the top no longer existed when the button at the bottom was pressed. An existing widget test failed and showed the problem. The new widget `StayLoaded` uses `AutomaticKeepAliveClientMixin` to keep the form in memory.

---

## 5. Tests

| Check                                  | Result                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------- |
| Backend tests (`npm test`)             | 49 of 49 pass                                                           |
| Flutter tests (`flutter test`)         | 33 of 33 pass                                                           |
| `flutter analyze`                      | No issues                                                               |
| Full flow in the web build (390 × 844) | Works                                                                   |
| Database upgrade from Week 14          | Tested on copies: all users, scans and findings kept                    |
| Android                                | The APK builds with the new code. The full flow is **not tested on a phone yet** |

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

Node.js 24 or newer is needed. Without an email service, the codes are written to text files in `backend/data/outbox`. For a real phone, set `HOST=0.0.0.0` in `backend/.env` and run `flutter run --dart-define=API_URL=http://<computer-ip>:4000`.

---

## 7. Viva answers

1. **How does the app read more than 100 pages?**
   The server collects addresses from the sitemap and from the links on each page. Four workers take addresses from one queue, and a shared timetable keeps them at five requests per second or less.
2. **Why are POST and DELETE endpoints not called?**
   They could create, change or delete real data on the customer's website. A security check must not cause damage.
3. **How do you prove that somebody owns a website?**
   The server gives the user a random value. Only the owner can publish it as a DNS record or as a file on the website. The server then looks for it.
4. **How is a password reset made safe?**
   The code is random, works once, and expires. Only its hash is stored. The answer is the same whether or not the email has an account, and a reset ends all old sessions.
5. **How does two-factor sign-in work?**
   The phone app and the server share a secret. Both calculate a six-digit code from the secret and the current time. The secret is stored encrypted (AES-256-GCM).
6. **What happens when a user reaches a limit of the plan?**
   The server refuses with status 402 and a clear message. The app only shows the limits; the server enforces them.

---

## 8. Member contributions

> Fill this in before submitting.

| Member         | Contribution this week |
| -------------- | ---------------------- |
| Munib Ahmad    |                        |
| Muhammad Asad  |                        |
| Hamid Ali      |                        |
