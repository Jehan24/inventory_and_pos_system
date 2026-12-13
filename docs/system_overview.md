# System Overview (AI HANDOFF FILE — read this first, update after every milestone)

_Last updated: 2026-12-11 · Session 2 · End of Milestone 4 (4 of 9 milestones written; 14 of 30 FRs fully or partly done)_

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
   │     │                           inventory/ (StockService, InventoryService, controller), sms/ (gateways, service, retry loop, log endpoint)
   │     │                           (prisma/seed.ts: admin, settings, discount codes, categories; prisma/sql/: CHECK constraint)
   │     └─ health/                  GET /api/v1/health
   └─ web/                 Next.js
      └─ src/app (login, change-password, (app)/dashboard, (app)/admin/users), components (auth-provider, ui/*), app/(app)/inventory/{products,categories-suppliers}, app/(app)/inventory/{stock-in,adjustments,stock-levels,movements}, app/(app)/admin/{users,sms-logs}, hooks (use-users, use-catalog, use-products, use-inventory), components (product-picker, stock-badge), lib (api, session, roles, validation)
```
Module convention for new features: see `architecture.md` §3 (`src/modules/<feature>/...`).

## 6. Feature Status
**Progress snapshot (end of Milestone 4):** 4 of 9 milestones written. Nothing has been compiled or run by the AI (no network) — the human runs/verifies each milestone locally; see Known Issues 1.

| Milestone | Scope | Status |
|---|---|---|
| 1 | Setup, Prisma schema, Nest/Next skeletons, docs | Done (verified by owner) |
| 2 | Auth, roles, staff accounts (FR-01..03) | Done (verified by owner) |
| 3 | Products, categories, suppliers, barcode (FR-04..07) | Done (verified by owner) |
| 4 | Inventory control (FR-08..14) | **Written, awaiting owner verification** |
| 5 | POS sales (FR-15..21) | **Next** |
| 6 | Payments, receipts, shifts (FR-22..25) | Pending |
| 7 | Reports, audit viewer, settings (FR-26..30) | Pending |
| 8 | Testing | Pending |
| 9 | Final documentation | Pending |

**Per-FR status** (full table with BR links: `feature_tracking.md`):
- Done: FR-01..09, FR-11, FR-12 (FR-04..07 verified by owner; FR-08, 09, 11, 12 await verification).
- Partial: **FR-10** (stock increase/decrease service done; wiring to sales in M5/M6), **FR-13** (SMS service + retry + adjustment trigger done; sale trigger in M6), **FR-14** (availability check done; cart enforcement in M5), **FR-29** (audit writes done for login/account/product/stock actions; viewer in M7).
- Not started: FR-15..28, FR-30.

## 7. Completed Features
- M1: monorepo, git, docker MySQL, env validation, full Prisma schema, Nest bootstrap (Swagger, Helmet, CORS, SRS error format, Zod pipe), health endpoint.
- M2: JWT auth (login/refresh/me/logout/change-password), global JwtAuthGuard + RolesGuard (default deny), staff accounts (FR-03) with last-admin/self protection, audit service, seed, bcryptjs, login throttling; frontend login, forced password change, role-based shell, 15-min idle logout + sliding refresh, Staff Accounts page.
- M3: categories, suppliers, products (search/filter/paginate, archive/restore, unique barcode+SKU, price-change audit, cashier cost hiding), barcode lookup (Open Food Facts adapter + cache + fallback), Products and Categories & Suppliers pages.
- M4: `StockService` (only writer of `stock_qty`; conditional decrease; movement rows), `SequenceService`, stock-in (FR-08), adjustments (FR-09), stock levels with In/Low/Out labels + counts (FR-11), movement history (FR-12), SMS module (simulated + Semaphore gateways, one alert/product/day, retry loop, `sms_logs`), availability check (FR-14 helper); pages: Stock-In, Stock Adjustment, Stock Levels, Stock Movement, SMS Alerts, dashboard stock card; reusable ProductPicker.
- Tests (Jest, mocked Prisma): guards, password, auth, users, products, categories, barcode (+gateway), stock service, inventory service, schemas, SMS, sequences, dates, env.

## 8. Pending Features
FR-15..FR-30 plus the sale-side wiring of FR-10, FR-13, FR-14. Next: **Milestone 5 (FR-15..21)**. Cross-milestone dependencies: `milestone_plan.md`.

## 9. Database Tables (schema.prisma — 18 models)
18 models in `schema.prisma`: users, categories, suppliers, products, barcode_lookups(+), stock_ins(+), stock_in_items(+), stock_movements, discount_codes(+), sales, sale_items, payments, void_requests, shifts, sms_logs, audit_logs, settings, sequences(+). Details/ERD: `database_design.md`.
Migrations so far: `init` (M1) and the hand-made `stock_qty_check` (CHECK `stock_qty >= 0`, M3). M4 added **no** schema change.
Tables actively written by code: users, categories, suppliers, products, barcode_lookups, stock_ins, stock_in_items, stock_movements, sms_logs, audit_logs, sequences, settings (seed only), discount_codes (seed only). Not yet used: sales, sale_items, payments, void_requests, shifts.

## 10. API Endpoints
Implemented (`/api/v1`), all JWT-protected unless marked public:
- health: `GET /health` (public)
- auth: `POST /auth/login` (public, 10/min/IP), `POST /auth/refresh`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/change-password`
- users (ADMIN): `GET/POST /users`, `GET/PATCH /users/{id}`
- catalog (ADMIN, INVENTORY): `GET/POST /categories`, `PATCH /categories/{id}`, `GET/POST /suppliers`, `PATCH /suppliers/{id}`
- products: `GET /products`, `GET /products/{id}` (all roles; cashier: no cost, no archived); `POST /products`, `PATCH /products/{id}`, `GET /products/lookup/{barcode}` (ADMIN, INVENTORY)
- stock: `POST /stock/in` (INVENTORY only), `POST /stock/adjustments` (ADMIN, INVENTORY), `GET /stock/levels` (all roles), `GET /stock/movements` (ADMIN, INVENTORY)
- sms: `GET /sms-logs` (ADMIN)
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

## 14. Current Milestone
**Milestone 4 — written, awaiting owner verification.** Commit: `feat(inventory): implement stock management module`. M1-M3 verified by the owner.
Owner verification checklist for M4: see the hand-test list in the chat message / `development_log.md` entry (stock-in, adjustment, levels labels, movements, SMS log, CHECK constraint).

## 15. Next Tasks (Milestone 5 — POS sales, FR-15..21)
1. Housekeeping: apply M4, `npm install`, set `SMS_RETRY_INTERVAL_MS` (optional), set the SMS alert number in the DB, `npm test`, verify M4 by hand, commit.
2. `SalesModule` (CASHIER only): `POST /sales` (creates an `OPEN` cart, assigns `SL-YYYY-000001` via `SequenceService.nextNumber(tx,'SL')` — FR-19), `PATCH /sales/{id}` (add/change quantity/remove/clear items, set or clear discount, hold, resume), `GET /sales/{id}`, `GET /sales?status=HELD` (own sales). Cashier owns the sale; others get 404/403.
3. Items (FR-15/16): add by `productId` (the POS scan sends the barcode to `GET /products?barcode=` first). Snapshot name/barcode/unitPrice/unitCost into `sale_items`. Archived products cannot be added. Merge same product into one line.
4. FR-14: on every cart change call `StockService.checkAvailability`; return `warnings[]` (EXCEEDS_STOCK) and reject blocked items (OUT_OF_STOCK/ARCHIVED). No stock is deducted or reserved in M5 (BRL-03).
5. FR-18: ONE pure function `computeTotals(lines, discount, vatRate)` with `Prisma.Decimal`, half-up rounding to 2 dp (BRL-07); VAT rate from `settings` snapshotted on the sale; unit-test it heavily (SC/PWD, percent code, fixed code capped at subtotal, zero VAT).
6. FR-17: discount types SENIOR_CITIZEN / PWD (20%, `discountIdNumber` required) or an active `discount_codes` row (PERCENT/FIXED); one discount per sale; add `GET /discount-codes/validate?code=` (read-only for cashier; admin CRUD arrives in M7 with FR-30).
7. FR-20 hold/resume: `OPEN` <-> `HELD` (`heldAt`); re-run availability on resume.
8. FR-21: `POST /sales/{id}/void-requests` (CASHIER, reason required), `GET /void-requests` (admin: all; cashier: own), `PATCH /void-requests/{id}` (ADMIN approve/reject with optional note). Approved void/refund of a `COMPLETED` sale: in one transaction set sale `VOIDED`/`REFUNDED`, restore stock with `StockService.increase` (type VOID/REFUND, reference = transaction no.), audit `VOID`/`REFUND`. E2E testable only after M6 creates completed sales — unit-test with mocks now. **Proposed rule (confirm):** cancelling an unpaid cart is done directly by the cashier (status `VOIDED`, no approval, no stock effect); only paid sales need request + approval.
9. Frontend: POS screen (keyboard + scanner friendly: auto-focused scan/search bar, Enter adds, cart table with +/- and remove, totals panel, discount dialog, Hold button, disabled Pay button until M6), Held Sales list, request-void dialog, Admin "Void / Refund Approvals" page. Large touch-friendly buttons (SRS 7.1). Sale status badges: Held gray, Pending Payment blue, Completed green, Voided red, Refunded dark.
10. Tests, docs (this file, tracking, plan, log), commit `feat(pos): implement complete sales workflow`.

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

## 17. How To Continue Development
1. Read this file, then `milestone_plan.md` and `feature_tracking.md`. Section 6 has the progress snapshot; section 15 is the exact work order.
2. `docker compose up -d`; `npm install`; copy `.env.example` files (`apps/api/.env` needs `JWT_SECRET` 32+ chars; see `.env.example` for all variables); `npm run db:generate`; apply migrations (`npm run db:migrate`); `npm run prisma:seed -w @inventory-pos/api`; `npm test` — fix anything broken before new work.
3. Implement only the current milestone (section 15). Follow the module layout in `architecture.md` section 3. Every endpoint needs `@Roles`/`@AnyRole`, a Zod pipe, Swagger decorators, audit entries where FR-29 applies, and a transaction wherever `database_design.md` says so. Stock quantities change ONLY through `StockService`.
4. Per milestone deliver: objectives, files, tree, code, DB changes, endpoints, test steps, commit message, updated overview. The owner applies the zip/patch, verifies locally and reports back.
5. Before ending ANY session (even mid-milestone): update sections 6-15 here, `feature_tracking.md`, and add a `development_log.md` entry that lists exactly what is half-done.
6. Test accounts used by the owner: `admin` (ADMIN), `inventory1` (INVENTORY_STAFF), `cashier1` (CASHIER) — created through the Staff Accounts screen; passwords are set by the owner.
