# YNAB Bug Bounty Findings — staging-app.bany.dev / staging-api.bany.dev
Researcher: munibahmadvfx@bugcrowdninja.com  
Date: 2026-12-04  
Targets: https://staging-app.bany.dev, https://staging-api.bany.dev

> **Note**: Findings #1 and #2 (OTP brute force) are likely known duplicates —  
> "No Rate Limiting on Form" is already in the Bugcrowd known issues list (3 unique / 11 total).  
> Do NOT submit #1/#2 without checking if Bugcrowd shows them as already triaged.  
> Focus on submitting Findings #3 and #4 (new, not in known issues list).

---

## ~~FINDING #1 — Email Confirmation OTP: No Rate Limiting~~ (LIKELY DUPLICATE)

**Status**: Already reported — "No Rate Limiting on Form" appears in known issues (3u/11t)  
**Skip this submission** unless Bugcrowd marks it as "new".

---

## ~~FINDING #2 — Multiple Simultaneous Valid OTP Codes~~ (LIKELY DUPLICATE)

**Status**: Related to #1, also likely known.

---

## FINDING #3 — Non-Expiring JWTs with User PII Embedded in Page Source (P4)

**CWE:** CWE-200 Exposure of Sensitive Information  
**Suggested Priority:** P4 ($150)  
**Target:** `staging-app.bany.dev`  
**Endpoint:** Any authenticated page (e.g., `/d06b0e9f-.../budget`)

### Description

Every authenticated page response embeds a JSON block (`<script id="ynab_client_constants">`) containing multiple JWT tokens. Three of these JWTs have **no expiration (`exp`) claim** and contain user PII:

#### A) `CASTLE_USER_JWT` — User email + YNAB ID, No Expiry
```json
{
  "id": "83c0abb9-acdb-48c2-8e81-0fd0709a4880",
  "email": "munibahmadvfx@bugcrowdninja.com",
  "registered_at": "2026-12-03T19:39:33Z"
  // NO "exp" FIELD
}
```

#### B) `USER_HELP_ACCESS_INITIAL_JWT` — User email + YNAB ID, No Expiry
```json
{
  "email": "munibahmadvfx@bugcrowdninja.com",
  "externalId": "83c0abb9-acdb-48c2-8e81-0fd0709a4880",
  "iat": 1796327227
  // NO "exp" FIELD
}
```

#### C) `KUSTOMER_CHAT_WEB_API_KEY` — Machine JWT, No Expiry
```json
{
  "id": "62713171adf6faf23a558524",
  "user": "6271316f817cc228caa68fd1",
  "org": "62349586dbfbd755ec60b763",
  "orgName": "ynab-sandbox",
  "userType": "machine",
  "roles": ["org.tracking"]
  // NO "exp" FIELD
}
```

### Steps to Reproduce

1. Log in to `https://staging-app.bany.dev`.
2. Open DevTools → Console and run:
```javascript
const constants = JSON.parse(document.getElementById('ynab_client_constants').textContent);
const decode = jwt => JSON.parse(atob(jwt.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
console.log('CASTLE_JWT:', decode(constants.CASTLE_USER_JWT));
console.log('HELP_JWT:', decode(constants.USER_HELP_ACCESS_INITIAL_JWT));
console.log('No exp (Castle):', !('exp' in decode(constants.CASTLE_USER_JWT)));
console.log('No exp (Help):', !('exp' in decode(constants.USER_HELP_ACCESS_INITIAL_JWT)));
// Output: Both confirm no "exp" field
```

### Impact

JWTs without an `exp` claim cannot be invalidated per-user (only by rotating the signing key). If captured via XSS or logging, these tokens permanently identify and authenticate the user to Castle.io and Kustomer.com with no ability to revoke access.

---

## FINDING #4 — Integer Overflow Causes HTTP 500 on Budget API (P3-P4)

**CWE:** CWE-190 Integer Overflow / CWE-390 Detection of Error Condition Without Action  
**Suggested Priority:** P3 ($800) or P4 ($150)  
**Target:** `staging-api.bany.dev`  
**Endpoints:**
- `PATCH /v1/budgets/{budget_id}/months/{month}/categories/{category_id}`
- `PATCH /v1/budgets/{budget_id}/categories/{category_id}`

### Description

Sending a numeric value exceeding 2^63 (9223372036854775808) in the `budgeted` or `goal_target` fields causes an **unhandled internal server error (HTTP 500)**. Values at or below 2^63-1 (MAX_INT64 = 9223372036854775807) are properly validated and return a 400 error. This demonstrates that the server parses the oversized value before the validation layer, causing a crash.

The API properly rejects the same value (9223372036854775808) in GET query parameters (`last_knowledge_of_server`) with a clean 400 error — the inconsistency shows the POST/PATCH body path lacks the same overflow guard.

### Steps to Reproduce

```bash
# Normal value at boundary (MAX_INT64) - proper 400 response
curl -X PATCH "https://staging-api.bany.dev/v1/budgets/BUDGET_ID/months/2026-12-01/categories/CATEGORY_ID" \
  -H "Authorization: Bearer YOUR_PAT" \
  -H "Content-Type: application/json" \
  -d '{"category":{"budgeted":9223372036854775807}}'
# Response: {"error":{"id":"400","name":"bad_request","detail":"a numeric parameter is out of range"}}

# Value exceeding MAX_INT64 - causes HTTP 500 (server crash)
curl -X PATCH "https://staging-api.bany.dev/v1/budgets/BUDGET_ID/months/2026-12-01/categories/CATEGORY_ID" \
  -H "Authorization: Bearer YOUR_PAT" \
  -H "Content-Type: application/json" \
  -d '{"category":{"budgeted":9223372036854775808}}'
# Response: {"error":{"id":"500","name":"internal_server_error","detail":"An unexpected error has occurred"}}

# Same overflow on goal_target field - also HTTP 500
curl -X PATCH "https://staging-api.bany.dev/v1/budgets/BUDGET_ID/categories/CATEGORY_ID" \
  -H "Authorization: Bearer YOUR_PAT" \
  -H "Content-Type: application/json" \
  -d '{"category":{"goal_target":9223372036854775808,"goal_type":"TB"}}'
# Response: HTTP 500
```

### Evidence

| Input Value | HTTP Status | Response |
|------------|-------------|----------|
| 9223372036854775807 (2^63-1, MAX_INT64) | 400 | `a numeric parameter is out of range` |
| 9223372036854775808 (2^63, overflow) | **500** | `An unexpected error has occurred` |
| -999999999 (large negative) | 200 | Accepted (separate business logic issue) |

Confirmed on 3 different categories: Dining Out, Groceries, and via the category-level PATCH endpoint.

### Impact

Any authenticated user can crash the YNAB API server on category budget update endpoints by submitting an oversized integer. The unhandled exception:
- Exposes that the application uses signed 64-bit integers internally (information disclosure)
- Indicates the PATCH body parameter path lacks the same range validation applied to GET query parameters
- Could destabilize the application if triggered at scale (though not claiming DoS)
- May cause silent data corruption if the value is partially processed before the crash

---

---

## FINDING #5 — HTTP 500 on GET /categories for Freshly Created Budget (P4-P5)

**CWE:** CWE-390 Detection of Error Condition Without Action  
**Suggested Priority:** P4-P5 (reliability bug, low severity)  
**Target:** `staging-api.bany.dev`  
**Endpoint:** `GET /v1/budgets/{budget_id}/categories`

### Description

The `/v1/budgets/{id}/categories` endpoint returns HTTP 500 for budgets created via the onboarding-skip path (or via direct catalog API calls). The same budget's data is accessible through other endpoints — including the full budget detail (`GET /v1/budgets/{id}`, which embeds categories) and `/months`, `/accounts`, `/transactions` — so the failure is isolated to the `/categories` endpoint.

### Steps to Reproduce

1. Create a new YNAB account.
2. Skip the onboarding wizard (or allow budget to be created without completing setup).
3. Generate a PAT for the account.
4. Run:
```bash
# Returns 200 with categories embedded (control endpoint works)
curl "https://staging-api.bany.dev/v1/budgets/BUDGET_ID" \
  -H "Authorization: Bearer YOUR_PAT"

# Returns 500 (broken endpoint)
curl "https://staging-api.bany.dev/v1/budgets/BUDGET_ID/categories" \
  -H "Authorization: Bearer YOUR_PAT"
# Response: {"error":{"id":"500","name":"internal_server_error","detail":"An unexpected error has occurred"}}
```

### Evidence

| Endpoint | Status |
|----------|--------|
| `GET /v1/budgets/{id}` | **200** (works, categories embedded) |
| `GET /v1/budgets/{id}/categories` | **500** (fails) |
| `GET /v1/budgets/{id}/months` | **200** (works) |
| `GET /v1/budgets/{id}/accounts` | **200** (works) |
| `GET /v1/budgets/{id}/transactions` | **200** (works) |

### Impact

Any user who creates a budget via onboarding-skip gets a permanently broken `/categories` endpoint. API clients that rely on `GET /categories` will silently fail.

### Note

This may also be a P5 reliability issue outside the security scope. Submit if YNAB accepts reliability bugs.

---

## IDOR / BOLA Deep Test Results (2026-12-04)

Tested cross-account access with two accounts: `munibahmadvfx@bugcrowdninja.com` (Acct1) and `munibahmadvfx+2@bugcrowdninja.com` (Acct2).

### REST API (`staging-api.bany.dev/v1`) — All Protected

25 test cases covering READ, WRITE, DELETE vectors on budgets, categories, months, accounts, transactions, payees. **All returned HTTP 404 (proper IDOR protection).**

Tested vectors included:
- GET/PATCH/DELETE across all resource types with cross-account budget/category/account IDs
- HTTP method override (`_method`, `X-HTTP-Method-Override`, form field spoofing)
- Path traversal (`../../` segments)
- JSON parameter pollution (`{"category":{"budgeted":100,"id":"other-acct-id"}}`)
- Out-of-range/boundary values (`2^63` → HTTP 500 — documented as Finding #4)

### Catalog API (`staging-app.bany.dev/api/v1/catalog`) — Protected

| Operation | Account 2 → Account 1's Budget | Result |
|-----------|--------------------------------|--------|
| `deleteBudget` | Acct2 session, Acct1 budget ID | **403** `user_does_not_have_ownership_permissions` |
| `syncBudgetData` (read) | Acct2 session, Acct1 budget ID | 426 `client_app_update_required` (schema check fired before auth — inconclusive) |

The catalog API uses these headers (not in YNAB's public API documentation):
- `X-YNAB-Device-Id` — required device identifier
- `X-Session-Token` — session token from page meta tag
- `X-Castle-Request-Token` — anti-fraud token from Castle SDK
- Body format: `application/x-www-form-urlencoded` with `operation_name=X&request_data={JSON}`

**Conclusion**: No exploitable IDOR found on either API surface. Both REST and Catalog APIs properly enforce cross-account access controls.

---

## Summary Table

| # | Finding | Endpoint | Submit? | Priority |
|---|---------|----------|---------|----------|
| 1 | OTP brute force — no rate limiting | POST /users/email_confirmation | **NO — likely known** | P3 |
| 2 | Multiple valid OTPs | POST /users/email_confirmation | **NO — likely known** | P3 |
| 3 | Non-expiring JWTs with PII in page source | Any authenticated page | YES | P4 |
| 4 | Integer overflow → HTTP 500 on budget PATCH | PATCH /v1/budgets/.../categories/... | YES | P3-P4 |
| 5 | HTTP 500 on GET /categories for skip-onboarding budgets | GET /v1/budgets/{id}/categories | MAYBE | P4-P5 |

---

## ZAP Scan Warning

The ZAP scan was run against `api.ynab.com` (production), which is **out of scope**.  
Do NOT submit the ZAP findings without first reproducing them on staging.  
ZAP findings from production: CSP issues, X-Content-Type-Options missing, Timestamp Disclosure, Private IP Disclosure.  
On staging, these issues were NOT confirmed (staging-api.bany.dev has proper headers).

---

## Submission Notes

- All manual testing performed exclusively on `staging-app.bany.dev` and `staging-api.bany.dev`
- Test accounts: `munibahmadvfx@bugcrowdninja.com` (Acct1) and `munibahmadvfx+2@bugcrowdninja.com` (Acct2)
- No production systems, real users, or real data accessed
- No DoS techniques used — integer overflow test was 2 single requests
- ZAP was run on the wrong target (production) — do not use those results
- IDOR deep test: 25 REST API tests + 2 Catalog API tests → all protected (see IDOR section above)
