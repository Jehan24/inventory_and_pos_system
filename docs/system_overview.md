# System Overview (AI HANDOFF FILE — read this first, update after every milestone)

_Last updated: 2026-12-11 · Session 2 · End of Milestone 5 (5 of 9 milestones written; 22 of 30 FRs fully or partly done)_

## 1. Project Summary
Web-based **Inventory and POS System** for a small Philippine retail store (grocery/minimart). One system joins the cash counter and stock room: cashiers scan items, apply discounts, take cash or e-wallet/card payments, print receipts; stock updates automatically; the owner gets SMS low-stock alerts, approves voids/refunds, and views reports. Academic project: Group 6, BSIT 1-3 Ladderized, *System Integration and Architecture 1*. Requirements: `Group6_BRD.pdf` v1.0 (Nov 26 2026) and `SRS_Inventory_and_POS_System.pdf` v1.0 (Nov 21 2026) — these are the source of truth; never drop a requirement.

## 2. Business Goals (BRD §3)
OBJ-01 checkout <1 min · OBJ-02 pricing errors 5/wk -> 1/wk · OBJ-03 stock accuracy >=98% · OBJ-04 same-day low-stock alerts 100% · OBJ-05 daily summary <5 min · OBJ-06 >=15% cashless sales. Out of scope: online store, customer accounts/loyalty, multi-branch, accounting/BIR invoicing, mobile app, offline mode (BR-18).

## 3. User Roles
`ADMIN` (owner), `INVENTORY_STAFF`, `CASHIER`. Customers don't log in. Full matrix: `roles_and_permissions.md`.

## 4. Tech Stack
Next.js 15 (App Router) + TypeScript + Tailwind 3.4 + ShadCN + TanStack Query v5 · NestJS 11 + TypeScript + Swagger · Zod validation · MySQL 8 + Prisma 6 · JWT + bcrypt · Jest · Git. **Deviates from SRS §5.2 (Express/Bootstrap) by owner mandate.**

## 5. Project Structure
```
inventory-pos/
├─ package.json            npm workspaces (apps/*)
├─ docker-compose.yml      MySQL 8 (db inventory_pos, user pos_user/pos_password)
├─ docs/                   all handoff documents (this folder)
└─ apps/
   ├─ api/                 NestJS
   │  ├─ prisma/schema.prisma        full schema, 18 models (SRS §7.4 + extras)
   │  └─ src/
   │     ├─ main.ts                  helmet, CORS, prefix api/v1, Swagger /api/docs, exception filter
   │     ├─ app.module.ts            ConfigModule(Zod env), Prisma, Common, Audit, Auth, Users, Health + global JWT/Roles guards
   │     ├─ config/env.ts            Zod env schema
   │     ├─ prisma/                  global PrismaService
   │     ├─ common/                  guards (jwt, roles), decorators, filters, pipes, PasswordService, shared Zod schemas
   │     ├─ common/                  + sequence.service.ts (SI-/ADJ-/SL- numbers), utils/dates.ts (Asia/Manila), utils/prisma-errors.ts
   │     ├─ modules/                 audit/, auth/, users/, categories/, suppliers/, products/, barcode/,
   │     │                           inventory/ (StockService, InventoryService, controller), sms/ (gateways, service, retry loop, log endpoint),
   │     │                           sales/ (SalesService cart+lifecycle, totals.ts, VoidRequestsService, discount-code validate)
   │     │                           (prisma/seed.ts: admin, settings, discount codes, categories; prisma/sql/: CHECK constraint)
   │     └─ health/                  GET /api/v1/health
   └─ web/                 Next.js
      └─ src/app (login, change-password, (app)/dashboard, (app)/admin/users), components (auth-provider, ui/*), app/(app)/inventory/{products,categories-suppliers}, app/(app)/inventory/{stock-in,adjustments,stock-levels,movements}, app/(app)/pos/{page,held,sales}, app/(app)/admin/{users,sms-logs,approvals}, hooks (use-users, use-catalog, use-products, use-inventory, use-sales, use-debounce), components (product-picker, stock-badge, sale-status-badge), lib (api, session, roles, validation)
```
Module convention for new features: see `architecture.md` §3 (`src/modules/<feature>/...`).

## 6. Feature Status
**Progress snapshot (end of Milestone 5):** 5 of 9 milestones written. Nothing has been compiled or run by the AI (no network) — the owner verifies each milestone locally (see Known Issues 1).

| Milestone | Scope | Status |
|---|---|---|
| 1 | Setup, Prisma schema, Nest/Next skeletons, docs | Done (verified by owner) |
| 2 | Auth, roles, staff accounts (FR-01..03) | Done (verified by owner) |
| 3 | Products, categories, suppliers, barcode (FR-04..07) | Done (verified by owner) |
| 4 | Inventory control (FR-08..14) | Done (verified by owner) |
| 5 | POS sales (FR-15..21) | **Written, awaiting owner verification** |
| 6 | Payments, receipts, shifts (FR-22..25) | **Next** |
| 7 | Reports, audit viewer, settings (FR-26..30) | Pending |
| 8 | Testing | Pending |
| 9 | Final documentation | Pending |

**Per-FR status** (full table with BR links: `feature_tracking.md`):
- Done: FR-01..09, FR-11, FR-12, FR-14..21 (FR-15..21 await owner verification; FR-21 can only be tried end-to-end after M6 because paid sales do not exist yet).
- Partial: **FR-10** (stock service + void/refund restore done; deduction when a sale is paid comes in M6), **FR-13** (SMS service + adjustment trigger done; sale trigger in M6), **FR-29** (audit writes done for login/account/product/stock/void-request actions; viewer in M7).
- Not started: FR-22..28, FR-30.

## 7. Completed Features
- M1: monorepo, git, docker MySQL, env validation, full Prisma schema, Nest bootstrap (Swagger, Helmet, CORS, SRS error format, Zod pipe), health endpoint.
- M2: JWT auth (login/refresh/me/logout/change-password), global JwtAuthGuard + RolesGuard (default deny), staff accounts (FR-03), audit service, seed, bcryptjs, login throttling; login, forced password change, role-based shell, 15-min idle logout, Staff Accounts page.
- M3: categories, suppliers, products (search/filter/paginate, archive/restore, unique barcode+SKU, price-change audit, cashier cost hiding), barcode lookup (Open Food Facts adapter + cache + fallback), Products and Categories & Suppliers pages.
- M4: `StockService` (only writer of `stock_qty`), `SequenceService`, stock-in, adjustments, stock levels, movement history, SMS module (simulated + Semaphore, one alert/product/day, retry loop), availability check; Stock-In, Stock Adjustment, Stock Levels, Stock Movement, SMS Alerts pages, ProductPicker.
- M5: sales cart API (create/current/list/get/patch actions), transaction numbers `SL-YYYY-000001`, `computeTotals` (VAT-exclusive, half-up), Senior/PWD 20% with ID number, discount codes (read), hold/resume with re-pricing, cancel unpaid, FR-14 enforcement + warnings, void/refund requests with admin approve/reject and stock restore; POS screen (scan bar, cart, qty controls, totals, discount dialog, hold/clear/cancel), Held Sales, My Sales (+ request void/refund), Void/Refund Approvals pages.
- Tests (Jest, mocked Prisma): guards, password, auth, users, products, categories, barcode (+gateway), stock service, inventory service, schemas, SMS, sequences, dates, env, totals, sales service, void requests.

## 8. Pending Features
FR-22..FR-30 plus the sale-side wiring of FR-10 (deduct on payment) and FR-13 (SMS after a sale). Next: **Milestone 6 (FR-22..25)**. Cross-milestone dependencies: `milestone_plan.md`.

## 9. Database Tables (schema.prisma — 18 models)
18 models in `schema.prisma`: users, categories, suppliers, products, barcode_lookups(+), stock_ins(+), stock_in_items(+), stock_movements, discount_codes(+), sales, sale_items, payments, void_requests, shifts, sms_logs, audit_logs, settings, sequences(+). Details/ERD/lifecycle: `database_design.md`.
Migrations so far: `init` (M1) and the hand-made `stock_qty_check` (CHECK `stock_qty >= 0`, M3). M4 and M5 added **no** schema change.
Tables actively written by code: users, categories, suppliers, products, barcode_lookups, stock_ins, stock_in_items, stock_movements, sms_logs, audit_logs, sequences, sales, sale_items, void_requests; settings and discount_codes (seed only). Not yet used: payments, shifts.

## 10. API Endpoints
Implemented (`/api/v1`), all JWT-protected unless marked public:
- health: `GET /health` (public)
- auth: `POST /auth/login` (public, 10/min/IP), `POST /auth/refresh`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/change-password`
- users (ADMIN): `GET/POST /users`, `GET/PATCH /users/{id}`
- catalog (ADMIN, INVENTORY): `GET/POST /categories`, `PATCH /categories/{id}`, `GET/POST /suppliers`, `PATCH /suppliers/{id}`
- products: `GET /products`, `GET /products/{id}` (all roles; cashier: no cost, no archived); `POST /products`, `PATCH /products/{id}`, `GET /products/lookup/{barcode}` (ADMIN, INVENTORY)
- stock: `POST /stock/in` (INVENTORY only), `POST /stock/adjustments` (ADMIN, INVENTORY), `GET /stock/levels` (all roles), `GET /stock/movements` (ADMIN, INVENTORY)
- sms: `GET /sms-logs` (ADMIN)
- sales (CASHIER): `POST /sales`, `GET /sales/current`, `GET /sales`, `PATCH /sales/{id}` (actions: ADD_ITEM, SET_QUANTITY, REMOVE_ITEM, CLEAR_ITEMS, APPLY_ID_DISCOUNT, APPLY_CODE, REMOVE_DISCOUNT, HOLD, RESUME, CANCEL), `POST /sales/{id}/void-requests`; `GET /sales/{id}` (CASHIER own, ADMIN any)
- void requests: `GET /void-requests` (ADMIN all, CASHIER own), `PATCH /void-requests/{id}` (ADMIN)
- discounts: `GET /discount-codes/validate?code=` (CASHIER, ADMIN)
Planned: `api_design.md`.

## 11. Authentication Flow (implemented in M2)
1. `POST /auth/login {username,password}` -> username lowercased; bcrypt compare (constant-time even for unknown users) -> generic 401 `Invalid username or password`; deactivated account -> 403 `ACCOUNT_DEACTIVATED`. Success -> JWT `{sub, username, role}` TTL `JWT_EXPIRES_IN_SECONDS` (900) + user object; audit `LOGIN` / `LOGIN_FAILED`.
2. Client sends `Authorization: Bearer`. Global `JwtAuthGuard` (`@Public()` opts out) -> `JwtStrategy.validate` reloads the user from DB (deactivation/role change effective immediately) -> global `RolesGuard` (`@Roles()` / `@AnyRole()`; none declared = 403).
3. FR-02: frontend (`auth-provider.tsx`) tracks activity; while active it calls `POST /auth/refresh` at most every 3 min; after 15 min idle it calls `/auth/logout` (best effort) and redirects to `/login?reason=idle`. Server token also expires after 15 min. Any 401 clears the session and redirects.
4. New/reset accounts have `mustChangePassword=true`; the UI forces `/change-password` (`POST /auth/change-password`) before anything else. (Server does not yet block other endpoints for such users — see Known Issues.)
5. Token storage: memory + `sessionStorage` (cleared on tab close).

## 12. Business Rules (authoritative list — implement exactly)
- **BRL-01** `products.stock_qty` never < 0 (conditional UPDATE + DB CHECK). (NFR-09)
- **BRL-02** Barcode and SKU each unique (FR-07); at least one of them required; archived products cannot be sold but keep history; no hard deletes.
- **BRL-03** Stock is deducted only when a sale becomes `COMPLETED` (cash: at payment; e-wallet/card: after provider confirmation). Sale + payment + stock movements = ONE DB transaction. Held/open carts reserve nothing.
- **BRL-04** Approved void/refund of a `COMPLETED` sale restores stock (movement type VOID/REFUND). Cancelling an unpaid sale just closes it.
- **BRL-05** Cart qty > available stock -> warning; item with 0 stock -> blocked (FR-14).
- **BRL-06** Discount: Senior Citizen / PWD = 20% and `discountIdNumber` is **required**; or an active admin discount code (PERCENT or FIXED). One discount per sale (assumption).
- **BRL-07** Totals (assumption, see Open Questions): `subtotal = Σ unitPrice×qty`; `discount`; `base = subtotal − discount`; `VAT = base × vatRate/100`; `total = base + VAT`; rounded to 2 dp (half-up) using Decimal. VAT rate from `settings` (default 12), snapshotted on the sale.
- **BRL-08** Numbers come from `SequenceService.nextNumber(tx, prefix)` inside the transaction, key `<PREFIX>-<Manila year>`: sales `SL-YYYY-000001` (M5), stock-in `SI-YYYY-000001`, adjustments `ADJ-YYYY-000001`. Unique, gap-free (rollback does not consume).
- **BRL-09** Cash: `tendered >= total`; `change = tendered − total`.
- **BRL-10** E-wallet/card: sale `PENDING_PAYMENT` until provider confirms (API response or HMAC-signed webhook); wait max 30 s then payment `PENDING` (cashier retries or switches to cash). Only provider reference stored — no card/wallet data.
- **BRL-11** Low-stock SMS when stock <= reorder level after a sale or adjustment; max one per product per day (`sms_logs` unique productId+alertDate); SMS timeout 10 s -> status PENDING and retried; never blocks the sale.
- **BRL-12** Void/refund needs reason; cashier requests, admin approves/rejects; e-wallet/card refunds are only *recorded* (money returned outside the system).
- **BRL-13** One open shift per cashier; sales require an open shift (enforced from M6). `expected = opening + cash payments − cash refunds`; `difference = counted − expected`.
- **BRL-14** Session auto-expires after 15 min inactivity.
- **BRL-15** Audit log entries for: login, price change, stock adjustment, void, refund, account change (+ settings change, receipt reprint, void approval/rejection).
- **BRL-16** Passwords bcrypt-hashed (cost 10+); API keys only in server env.
- **BRL-17** Reprinted receipts carry the word `REPRINT`; reprints are audited.
- **BRL-18** Cashier sees only own sales/shifts/void requests.
- **BRL-19** (M4, implemented) Only `StockService` changes `stock_qty`. Decrease = conditional UPDATE (`stock_qty >= n`), failure = 409 `INSUFFICIENT_STOCK`; every change inserts a signed `stock_movements` row with `balanceAfter` and `referenceNo`. Items are processed in ascending product id to avoid deadlocks.
- **BRL-20** (M4) Stock-in: INVENTORY role only; supplier and products must exist and not be archived; delivery date not in the future (Manila); each product once per delivery; qty >= 1 integer.
- **BRL-21** (M4) Adjustments: reason + note (>=3 chars) required. DAMAGED/EXPIRED/LOST must reduce stock. COUNT_CORRECTION takes a signed change or a counted quantity (delta computed inside the transaction). Delta 0 is rejected. Archived products may be adjusted.
- **BRL-22** (M4) Stock status: OUT = qty <= 0; LOW = 0 < qty <= reorder level; IN = qty > reorder level. Stock levels never expose cost price.
- **BRL-23** (M4) Low-stock SMS fires after the transaction commits when qty <= reorder level (non-archived product). One `sms_logs` row per product per Manila day (unique key) — a second trigger the same day is ignored. Needs `settings.sms_alert_number`; if empty the alert is skipped with a warning. Delivery failure keeps the row PENDING; retry loop (every `SMS_RETRY_INTERVAL_MS`, default 60 s) gives 5 attempts then FAILED. SMS never blocks or rolls back stock changes.
- **BRL-24** (M4) FR-14: `checkAvailability` returns OK / EXCEEDS_STOCK (warning only) / OUT_OF_STOCK, ARCHIVED, NOT_FOUND (blocked). Final protection is BRL-19 at payment time.
- **BRL-25** (M5) One OPEN cart per cashier, created on the first action (`POST /sales` returns the existing open cart). Other carts are HELD. Transaction number `SL-YYYY-000001` is assigned at creation; cancelled carts keep theirs.
- **BRL-26** (M5) Transitions: OPEN->HELD->OPEN; OPEN/HELD->VOIDED by CANCEL (unpaid: no approval, no stock effect, audited only if it had items); COMPLETED->VOIDED/REFUNDED only through an approved request. Edits only when OPEN. Hold needs >= 1 item. Resume needs no other OPEN cart.
- **BRL-27** (M5) Lines snapshot name/barcode/price/cost when added; the same product is one line; quantity whole number 1..10,000. RESUME re-reads prices (changed prices produce `notices`), removes archived products, drops an invalid discount code and refreshes the VAT rate.
- **BRL-28** (M5) FR-14 in the cart: zero stock, archived or unknown product => 409 (`OUT_OF_STOCK`/`ARCHIVED`); quantity above stock => allowed with a `warnings` entry; reducing a quantity is never blocked. Stock is not reserved by carts or held sales.
- **BRL-29** (M5) One discount per sale. Senior Citizen/PWD = 20% of the subtotal and the ID number is mandatory; a code must exist and be active; PERCENT codes are percent of subtotal, FIXED codes are capped at the subtotal. Totals are recomputed after every change by `computeTotals` (half-up, VAT after discount, VAT rate from `settings`, snapshotted on the sale).
- **BRL-30** (M5) Void/refund request: only the cashier's own COMPLETED sale, reason >= 3 chars, one PENDING request per sale, whole sale only. Admin approve (stock restored per line with movement type VOID or REFUND, reference = transaction number; sale VOIDED or REFUNDED; audit VOID/REFUND) or reject (note required; audit *_REJECTED). One transaction; request row and sale row are locked. Card/e-wallet payments are flagged `manualProviderRefund` (money is returned outside the system).
- **BRL-31** (M5) A cashier sees only their own sales, shifts and void requests; cost prices are never sent to cashiers.

## 13. Known Issues / Open Questions
1. **Nothing has been compiled/run by the AI** (no network in the authoring environment). The owner verifies each milestone locally; M1-M3 were confirmed working. M4 is awaiting verification. Fix compile/type/version errors first.
2. SRS §5.2 (Express/Bootstrap) conflicts with the mandated stack — update the SRS text.
3. SRS endpoint table has PDF-extraction artifacts (`barcode;=`, `to;=`) — real params are `barcode` and `to`.
4. **VAT inclusive vs exclusive** unspecified. Assumed VAT-**exclusive** (BRL-07). Keep totals in one pure function so it is a one-place change (M5).
5. SC/PWD 20% applied to the whole sale (simplification of "qualified purchases") — confirm.
6. SRS allows only Inventory (not Admin) on `/stock/in`, so the admin account cannot receive deliveries and must use an Inventory account. Kept as written; one-line change in `inventory.controller.ts` if the instructor wants Admin too.
7. `/health` is public (NFR-05 allows only login + webhook) — deliberate ops exception.
8. Stock-in does not change product `costPrice` automatically (pending decision).
9. Quantities are integers (no weights).
10. `mustChangePassword` is enforced by the UI only; the API still serves other calls. Consider a guard in M9.
11. Passwords: min 8, letter + number, max 72. Old tokens stay valid until expiry (15 min) after a password change.
12. Throttling is in-memory per process, keyed by IP; behind a proxy set `trust proxy` at deploy (M9).
13. Last-admin check is not race-proof under concurrent requests (acceptable for one owner).
14. SRS says "bcrypt"; implemented with `bcryptjs` (same algorithm). Swap in `PasswordService` if required.
15. CHECK constraint migration was manual (`database_design.md`). New databases must apply it too (`migrate deploy` includes it if it was created via `--create-only`).
16. Open Food Facts category text is only a hint; products always start with stock 0.
17. `LIKE %x%` search is fine for hundreds/thousands of products.
18. **SMS alert number can only be set in the DB until the Settings screen (M7):** `UPDATE settings SET sms_alert_number='09171234567' WHERE id=1;` (row created by the seed). Without it, alerts are skipped (warning in the API log).
19. SMS retry loop is an in-process timer (`setInterval`); with several API instances each would retry (harmless: sends are guarded by status but a rare double-send is possible). Fine for a single-store deployment.
20. `GET /stock/levels` uses two raw SQL queries (column-to-column comparison is not expressible in Prisma). Table/column names are hard-coded: update them if the schema changes.
21. Stock-in does not support editing/cancelling a delivery (corrections are made with adjustments). Not required by the SRS.
22. Live SMS (Semaphore) and live payment adapters are written to the provider docs but untested against the real services; simulation is the default.
23. Void/refund is whole-sale only (no partial returns); the SRS does not specify partial refunds.
24. **Confirm with instructor/owner:** cancelling an unpaid cart needs no approval (BRL-26). The SRS says "void ... before or after payment" needs approval; we require approval only for paid sales because nothing happens to stock or money before payment.
25. Carts do not reserve stock; two cashiers can both hold the last unit. The conflict is caught at payment time in M6 (409 `INSUFFICIENT_STOCK`).
26. Sales are not linked to a shift yet (`shift_id` stays null) and a shift is not required. M6 adds both, plus the cash-drawer effect of approved cash refunds.
27. Approving a void/refund end-to-end can only be tested after M6 creates paid sales; M5 covers it with unit tests.
28. Transaction numbers are consumed by every cart, including cancelled ones; there are no gaps but not every number is a paid sale.
29. Discount code management (create/edit/disable) is admin-only and arrives with FR-30 in M7; until then use the seeded codes `WELCOME5` (5%) and `SAVE20` (PHP 20 off) or edit the table directly.
30. The POS screen has a disabled Pay button until M6.

## 14. Current Milestone
**Milestone 5 — written, awaiting owner verification.** Commit: `feat(pos): implement complete sales workflow`. M1-M4 verified by the owner.

## 15. Next Tasks (Milestone 6 — Payments, receipts, shifts, FR-22..25)
1. Housekeeping: apply M5, `npm install`, `npm test`, verify M5 by hand (cart, discounts, hold/resume, void request screens), commit.
2. **ShiftsModule (FR-25):** `POST /shifts/open {openingCash}`, `POST /shifts/close {countedCash}`, `GET /shifts/current` (CASHIER). One OPEN shift per cashier. `expectedCash = openingCash + Σ cash payments of the shift − cash refunded` (decide and document how approved cash voids/refunds count); `difference = countedCash − expectedCash`. Closing is refused while the cashier has OPEN/HELD/PENDING_PAYMENT sales. Enforce "a sale needs an open shift" in `SalesService.create` (409 `NO_OPEN_SHIFT`) and set `sale.shiftId`. Frontend: Open Shift and Close Shift screens; POS redirects to Open Shift when none is open.
3. **PaymentsModule (FR-22, FR-23, FR-10, FR-13):** `POST /sales/{id}/payments`.
   - Common completion routine `completeSale(tx, sale, payment)`: lock sale, require status OPEN or PENDING_PAYMENT, non-empty, `StockService.decrease` for every line in ascending product id (any 409 `INSUFFICIENT_STOCK` aborts everything), movement type SALE with reference = transaction number, payment PAID, sale COMPLETED + `completedAt`. One transaction (NFR-09). After commit: `SmsService.notifyLowStock(productIds)`.
   - Cash: `{method:'CASH', tendered}`; `tendered >= total`; `change = tendered − total`; completes immediately.
   - E-wallet/card: `{method:'EWALLET'|'CARD'}`; `PaymentGateway` interface + simulated PayMongo (default, `PAYMENT_MODE=simulation`) + live adapter; payment `PENDING` with `providerRef` + `checkoutUrl`/QR, sale -> `PENDING_PAYMENT` (not editable), wait up to 30 s (`PAYMENT_TIMEOUT_MS`) for confirmation; confirmed -> completeSale; timeout/failure -> payment stays PENDING/FAILED and the cashier can retry, switch to cash (supersede the pending payment, sale back to OPEN) or cancel. Stock is deducted only after confirmation. Store only the provider reference (NFR-06).
   - `POST /webhooks/payment` (`@Public()`, HMAC-SHA256 signature check with `PAYMONGO_WEBHOOK_SECRET`, idempotent) completes the sale when the confirmation arrives late. Dev-only `POST /dev/payments/{ref}/simulate` (disabled when `PAYMENT_MODE=live`).
4. **Receipts (FR-24):** `GET /sales/{id}/receipt` returns store name (settings), transaction no., date/time (Manila), items, discount, VAT, total, payment method, tendered/change, cashier; `?reprint=true` adds the `REPRINT` marker and audits `RECEIPT_REPRINT`. Frontend: printable receipt page (print stylesheet for 58/80 mm), print after payment, Receipt Reprint list (completed sales of the cashier, link from My Sales).
5. Frontend: Pay dialog on the POS screen (cash: amount tendered, quick buttons, change preview; e-wallet/card: waiting state, retry/switch to cash), completion screen with receipt + "New sale".
6. Void/refund of cash sales: decide the shift effect (see step 2). With paid sales now existing, run the full FR-21 flow end to end.
7. Tests (payments service, completion transaction, signature check, shift math), docs, commit `feat(payments): implement checkout and receipt system`.

## 16. Development Decisions
- D1 NestJS+Next.js despite SRS §5.2 (owner mandate).
- D2 Zod for validation (pipe + `*.schemas.ts`); Swagger via decorators/`@ApiBody`. Consider `nestjs-zod` if schema duplication hurts.
- D3 Tailwind **3.4** (not 4) for stable ShadCN setup; no animation plugins.
- D4 Payment & SMS behind gateway interfaces with `simulation` mode defaults; Barcode uses real Open Food Facts with cache table.
- D5 Prisma `Decimal(12,2)` for money; integer quantities; snapshots on sale items.
- D6 Single-row `settings` (id=1); discount codes in own table (NFR-11).
- D7 Extra tables: barcode_lookups, stock_ins, stock_in_items, discount_codes, sequences.
- D8 Soft-delete via `archived` / `isActive`; never hard delete business data.
- D9 Sale status `OPEN` added for active carts (SRS lists 5 display statuses).
- D10 API prefix `/api/v1`; errors in SRS format via global filter.
- D11 One commit per milestone (plus small prep commits); Conventional Commits.
- D12 `bcryptjs` instead of native `bcrypt` (no compile step on student machines); same algorithm.
- D13 JWT access token only (15 min, sliding refresh by client activity); no refresh-token table (YAGNI for a single-store system).
- D14 User is re-read on every request (JwtStrategy) so deactivation applies immediately.
- D15 Login failure message is generic; deactivated accounts get 403 only after a correct password.
- D16 Business-rule violations use HTTP 409 with custom `code` (`LAST_ADMIN`, `SELF_MODIFICATION`); error shape unchanged.
- D17 Usernames are stored lowercase; unique.
- D18 Native `<select>`, no animation libs; Dialog = Radix primitive without animation classes.
- D19 Audit rows written inside the caller's DB transaction (`AuditService.log(entry, tx)`).
- D20 Product creation never sets stock; `stock_qty` changes only via `StockService` (M4) so every change has a movement row.
- D21 Cashiers get products without `costPrice` (server-side removal), and never see archived products.
- D22 Barcode: digits only, 8-14 chars; SKU: uppercase `[A-Z0-9._-]`. Either one is required.
- D23 Barcode lookup never errors for provider problems: always 200 with `found:false` + message (NFR-08). Misses cached 7 days; hits cached permanently.
- D24 Category cannot be archived while active products use it; suppliers can be archived anytime.
- D25 Price/stock-sensitive money in API responses is a 2-decimal string; requests use numbers (max 2 decimals).
- D26 All stock writes go through `StockService` inside a caller-owned transaction; SMS/other side effects run after commit and never throw into the caller.
- D27 Numbers (`SI`, `ADJ`, `SL`) come from `sequences` keyed by Manila year; "today"/year always use Asia/Manila (UTC+8).
- D28 Stock levels summary counts are computed in SQL; per-status filtering resolves ids by raw SQL then filters with Prisma.
- D29 SMS provider selected by `SMS_MODE` via a DI factory; no `@nestjs/schedule` dependency — a small `setInterval` retry loop (`SmsRetryScheduler`) is enough.
- D30 Adjustment API takes a signed `quantityChange` or a `countedQuantity`; UI hides the sign (users type "units to remove").
- D31 `GET /sms-logs` and `/stock/levels` are additions to the SRS endpoint list (needed to verify FR-13 and satisfy FR-11 for cashiers).
- D32 Stock-in navigation shown to INVENTORY_STAFF only (matches SRS 7.3).
- D33 Cart edits use ONE endpoint (`PATCH /sales/{id}`) with a discriminated `action`; the response is always the whole updated sale (+ warnings/notices) so the UI never recomputes money.
- D34 The cart is created lazily by the first scan; `POST /sales` is idempotent per cashier (user-row lock), so double clicks or reloads never create extra carts.
- D35 `computeTotals` is a pure function in `sales/totals.ts`; VAT-exclusive assumption lives only there.
- D36 Unpaid carts are cancelled directly by the cashier (VOIDED, audit only if items); only paid sales go through request/approval.
- D37 Void and refund both restore the full stock; they differ in the final status (VOIDED/REFUNDED) and movement type (VOID/REFUND).
- D38 Cashiers never receive cost prices; sale lines keep `unitCost` internally for future profit reports.
- D39 POS scanning: Enter on a digits-only 8-14 value does an exact `barcode=` lookup immediately (no debounce); text search shows suggestions after 250 ms.
- D40 `GET /sales/current`, `GET /sales` and `GET /discount-codes/validate` are additions to the SRS endpoint list.

## 17. How To Continue Development
1. Read this file, then `milestone_plan.md` and `feature_tracking.md`. Section 6 has the progress snapshot; section 15 is the exact work order.
2. `docker compose up -d`; `npm install`; copy `.env.example` files (`apps/api/.env` needs `JWT_SECRET` 32+ chars; see `.env.example` for all variables); `npm run db:generate`; apply migrations (`npm run db:migrate`); `npm run prisma:seed -w @inventory-pos/api`; `npm test` — fix anything broken before new work.
3. Implement only the current milestone (section 15). Follow the module layout in `architecture.md` section 3. Every endpoint needs `@Roles`/`@AnyRole`, a Zod pipe, Swagger decorators, audit entries where FR-29 applies, and a transaction wherever `database_design.md` says so. Stock quantities change ONLY through `StockService`.
4. Per milestone deliver: objectives, files, tree, code, DB changes, endpoints, test steps, commit message, updated overview. The owner applies the zip/patch, verifies locally and reports back.
5. Before ending ANY session (even mid-milestone): update sections 6-15 here, `feature_tracking.md`, and add a `development_log.md` entry that lists exactly what is half-done.
6. Test accounts used by the owner: `admin` (ADMIN), `inventory1` (INVENTORY_STAFF), `cashier1` (CASHIER) — created through the Staff Accounts screen; passwords are set by the owner.
