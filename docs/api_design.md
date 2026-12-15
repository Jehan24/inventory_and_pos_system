# API Design

Base path `/api/v1`. JSON only (except CSV/PDF report downloads). Swagger UI: `/api/docs`. Auth: `Authorization: Bearer <JWT>`.
Error format (all errors): `{ "error": { "code", "message", "details": [...optional] } }`
Codes: `VALIDATION_ERROR`(400), `UNAUTHORIZED`(401), `FORBIDDEN`(403), `NOT_FOUND`(404), `CONFLICT`(409), `INTERNAL_ERROR`(500).

Custom business-rule error codes (HTTP 409): `SELF_MODIFICATION`, `LAST_ADMIN`, `DUPLICATE_BARCODE`, `DUPLICATE_SKU`, `DUPLICATE_NAME`, `DUPLICATE_CODE`, `CATEGORY_IN_USE`, `INSUFFICIENT_STOCK`, `OUT_OF_STOCK`, `ARCHIVED`, `SALE_NOT_EDITABLE`, `EMPTY_SALE`, `OPEN_SALE_EXISTS`, `SALE_NOT_HELD`, `SALE_NOT_CANCELLABLE`, `SALE_NOT_COMPLETED`, `SALE_NOT_PAYABLE`, `SALE_NOT_PENDING`, `REQUEST_PENDING`, `ALREADY_DECIDED`, `OPEN_SHIFT_EXISTS`, `NO_OPEN_SHIFT`, `UNFINISHED_SALES_EXIST`; 401: `INVALID_WEBHOOK_SIGNATURE`; 403: `ACCOUNT_DEACTIVATED`; 503: `PAYMENT_UNAVAILABLE`.

## SRS §7.3 endpoints (all required)
| # | Method | Path | FR | Milestone |
|---|---|---|---|---|
| 1 | POST | /auth/login | FR-01 | 2 (done) |
| 2 | GET | /products?search=&barcode= | FR-04, 11, 15 | 3 (done) |
| 3 | POST | /products | FR-04, 07 | 3 (done) |
| 4 | PATCH | /products/{id} | FR-04, 29 | 3 (done) |
| 5 | GET | /products/lookup/{barcode} | FR-06 | 3 (done) |
| 6 | GET, POST | /categories | FR-05 | 3 (done) |
| 7 | GET, POST | /suppliers | FR-05 | 3 (done) |
| 8 | POST | /stock/in | FR-08, 12 | 4 (done) |
| 9 | POST | /stock/adjustments | FR-09, 12, 13 | 4 (done) |
| 10 | GET | /stock/movements | FR-12 | 4 (done) |
| 11 | POST | /sales | FR-15, 19 | 5 (done) |
| 12 | PATCH | /sales/{id} (cart edit, hold, resume, discount) | FR-16, 17, 18, 20 | 5 (done) |
| 13 | GET | /sales/{id} | FR-15 | 5 (done) |
| 14 | POST | /sales/{id}/payments | FR-22, 23, 10 | 6 (done) |
| 15 | GET | /sales/{id}/receipt | FR-24 | 6 (done) |
| 16 | POST | /sales/{id}/void-requests | FR-21 | 5 (done) |
| 17 | PATCH | /void-requests/{id} | FR-21, 10 | 5 (done) |
| 18 | POST | /webhooks/payment | FR-23 | 6 (done) |
| 19 | POST | /shifts/open | FR-25 | 6 (done) |
| 20 | POST | /shifts/close | FR-25 | 6 (done) |
| 21 | GET | /reports/daily-sales?date= | FR-26 | 7 (done) |
| 22 | GET | /reports/inventory | FR-27 | 7 (done) |
| 23 | GET | /reports/top-products?from=&to= | FR-28 | 7 (done) |
| 24 | GET | /audit-logs | FR-29 | 7 (done) |
| 25 | POST | /users | FR-03 | 2 (done) |
| 26 | PATCH | /users/{id} | FR-03 | 2 (done) |
| 27 | GET, PATCH | /settings | FR-30 | 7 (done) |

## Additional endpoints (needed to satisfy FRs; not listed in SRS §7.3)
| Method | Path | Reason | Milestone |
|---|---|---|---|
| GET | /auth/me | session bootstrap, role-based menu | 2 (done) |
| POST | /auth/refresh | sliding 15-min session (FR-02) | 2 (done) |
| POST | /auth/logout | audit log of logout | 2 (done) |
| POST | /auth/change-password | forced change after create/reset | 2 (done) |
| GET | /users/{id} | edit form | 2 (done) |
| GET | /users | staff list screen | 2 (done) |
| PATCH | /categories/{id}, /suppliers/{id} | edit/archive (FR-05) | 3 (done) |
| GET | /products/{id} | single product | 3 (done) |
| GET | /stock/levels | In/Low/Out status list with search+filter (FR-11) | 4 (done) |
| GET | /sms-logs | view SMS alerts / verify FR-13 (admin) | 4 (done) |
| GET | /sales?status= | own sales list; HELD = held sales screen (FR-20) | 5 (done) |
| GET | /sales/current | cashier's open/pending cart (POS screen reload) | 5 (done, updated M6) |
| GET | /void-requests?status= | approvals screen (admin all, cashier own) | 5 (done) |
| GET | /discount-codes/validate?code= | FR-17 read-only check | 5 (done) |
| GET, POST, PATCH | /discount-codes, /discount-codes/{id} | FR-30 admin management | 7 (done) |
| GET | /shifts/current | cashier shift state + live drawer summary | 6 (done) |
| POST | /sales/{id}/payments/reopen | supersede pending e-wallet/card attempt and return sale to OPEN (switch to cash) | 6 (done) |
| POST | /dev/payments/{ref}/simulate | dev-only: simulate PayMongo status callback (disabled when `PAYMENT_MODE=live`) | 6 (done) |
| GET | /reports/*.csv / .pdf (and `?format=csv\|pdf`) | CSV & PDF report exports (FR-28) | 7 (done) |
| GET | /health | liveness + DB ping (public, no data) | 1 |

## External integrations (server-side adapters)
| API | Mode | Behaviour |
|---|---|---|
| Payment (PayMongo) | `PAYMENT_MODE=simulation` default | Creates fake payment reference + checkout URL/QR payload; status resolved by simulate endpoint or signed webhook; 30 s wait then `PENDING` |
| SMS (Semaphore) | `SMS_MODE=simulation` default | Logs to `sms_logs` as SENT without network; failure/timeouts (10 s) => `PENDING`, retried by scheduler |
| Barcode (Open Food Facts) | real public API | `GET /api/v2/product/{barcode}.json`; result cached in `barcode_lookups`; failure => manual entry |

Money values in responses are strings with 2 decimals (e.g. `"25.00"`); in requests they are numbers.

Swagger: every controller uses `@ApiTags`, `@ApiBearerAuth`, `@ApiOperation`, and documents error responses.

## PATCH /sales/{id} — actions (M5, updated M6)
One action per request, body `{ "action": ..., ... }`:
| action | extra fields | allowed when |
|---|---|---|
| ADD_ITEM | productId, quantity (default 1) | OPEN |
| SET_QUANTITY | productId, quantity | OPEN |
| REMOVE_ITEM | productId | OPEN |
| CLEAR_ITEMS | — | OPEN |
| APPLY_ID_DISCOUNT | discountType SENIOR_CITIZEN or PWD, idNumber | OPEN |
| APPLY_CODE | code | OPEN |
| REMOVE_DISCOUNT | — | OPEN |
| HOLD | — | OPEN with >= 1 item |
| RESUME | — | HELD, open shift exists, and cashier has no other OPEN/PENDING_PAYMENT cart |
| CANCEL | — | OPEN, HELD, or PENDING_PAYMENT (unpaid only) |
Response = full sale + `warnings[]` (FR-14) + `notices[]` (e.g. price changes on RESUME).
