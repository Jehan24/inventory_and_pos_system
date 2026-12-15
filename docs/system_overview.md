# System Overview (AI HANDOFF FILE — read this first, update after every milestone)

_Last updated: 2026-12-14 · Session 3 · End of Milestone 6 (6 of 9 milestones written; 25 of 30 FRs done, FR-29 in progress)_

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
   │     ├─ main.ts                  rawBody:true, helmet, CORS, prefix api/v1, Swagger /api/docs, exception filter
   │     ├─ app.module.ts            ConfigModule(Zod env), Prisma, Common, Audit, Auth, Users, Catalog, Inventory, Shifts, Sales, Payments, Receipts, Health
   │     ├─ config/env.ts            Zod env schema
   │     ├─ prisma/                  global PrismaService
   │     ├─ common/                  guards (jwt, roles), decorators, filters, pipes, PasswordService, SequenceService, utils/
   │     ├─ modules/                 audit/, auth/, users/, categories/, suppliers/, products/, barcode/,
   │     │                           inventory/ (StockService, InventoryService, controller), sms/ (gateways, service, retry loop, log endpoint),
   │     │                           shifts/ (ShiftsService, controller),
   │     │                           sales/ (SalesService cart+lifecycle, totals.ts, VoidRequestsService, discount-code validate),
   │     │                           payments/ (PaymentsService, PaymentGateway + Simulated/PayMongo adapters, webhook + dev simulate controllers),
   │     │                           receipts/ (ReceiptsService, controller)
   │     └─ health/                  GET /api/v1/health
   └─ web/                 Next.js
      └─ src/
         ├─ app/           login, change-password, (app)/dashboard, (app)/inventory/{products,categories-suppliers,stock-in,adjustments,stock-levels,movements},
         │                 (app)/pos/{page,shift,held,sales,receipts/page,receipts/[id]/page}, (app)/admin/{users,sms-logs,approvals}
         ├─ components/    auth-provider, ui/*, product-picker, stock-badge, sale-status-badge, receipt-view
         ├─ hooks/         use-users, use-catalog, use-products, use-inventory, use-sales, use-shifts, use-payments, use-debounce
         └─ lib/           api, session, roles, validation, format, utils
```
Module convention for new features: see `architecture.md` §3 (`src/modules/<feature>/...`).

## 6. Feature Status
**Progress snapshot (end of Milestone 6):** 6 of 9 milestones written. M1–M5 verified and committed by the owner; M6 code is packaged for local verification (`npm test` / `npm run build` not executed inside the authoring environment).

| Milestone | Scope | Status |
|---|---|---|
| 1 | Setup, Prisma schema, Nest/Next skeletons, docs | Done (verified by owner) |
| 2 | Auth, roles, staff accounts (FR-01..03) | Done (verified by owner) |
| 3 | Products, categories, suppliers, barcode (FR-04..07) | Done (verified by owner) |
| 4 | Inventory control (FR-08..14) | Done (verified by owner) |
| 5 | POS sales (FR-15..21) | Done (verified by owner) |
| 6 | Payments, receipts, shifts (FR-22..25) | **Written, awaiting owner verification** |
| 7 | Reports, audit viewer, settings (FR-26..30) | **Next** |
| 8 | Testing | Pending |
| 9 | Final documentation | Pending |

**Per-FR status** (full table with BR links: `feature_tracking.md`):
- Done: FR-01..25 (FR-10, FR-13, FR-22..25 await M6 local verification).
- Partial: **FR-29** (audit writes done for login/account/product/stock/sale/void-request/shift/receipt-reprint actions; admin viewer endpoint & UI in M7).
- Not started: FR-26..28, FR-30.

## 7. Completed Features
- M1: monorepo, git, docker MySQL, env validation, full Prisma schema, Nest bootstrap (Swagger, Helmet, CORS, SRS error format, Zod pipe), health endpoint.
- M2: JWT auth (login/refresh/me/logout/change-password), global JwtAuthGuard + RolesGuard (default deny), staff accounts (FR-03), audit service, seed, bcryptjs, login throttling; login, forced password change, role-based shell, 15-min idle logout, Staff Accounts page.
- M3: categories, suppliers, products (search/filter/paginate, archive/restore, unique barcode+SKU, price-change audit, cashier cost hiding), barcode lookup (Open Food Facts adapter + cache + fallback), Products and Categories & Suppliers pages.
- M4: `StockService` (only writer of `stock_qty`), `SequenceService`, stock-in, adjustments, stock levels, movement history, SMS module (simulated + Semaphore, one alert/product/day, retry loop), availability check; Stock-In, Stock Adjustment, Stock Levels, Stock Movement, SMS Alerts pages, ProductPicker.
- M5: sales cart API (create/current/list/get/patch actions), transaction numbers `SL-YYYY-000001`, `computeTotals` (VAT-exclusive, half-up), Senior/PWD 20% with ID number, discount codes (read), hold/resume with re-pricing, cancel unpaid, FR-14 enforcement + warnings, void/refund requests with admin approve/reject and stock restore; POS screen, Held Sales, My Sales, Void/Refund Approvals pages.
- M6:
  - `ShiftsModule`: open/close/current shift (`FR-25`), one `OPEN` shift per cashier, expected cash calculation (`opening + cash payments − cash voids/refunds`), unfinished-sales guard on close; Open/Close Shift UI (`/pos/shift`) + Cashier Shift dashboard card.
  - `SalesService`: requires open shift on `create`/`resume` and sets `shiftId`; `current` recovers `PENDING_PAYMENT`; `cancel` handles unpaid `PENDING_PAYMENT` sales.
  - `PaymentsModule`: Cash (`tendered >= total`, change, atomic stock deduction via `StockService.decrease` + `SALE` movements + post-commit `SmsService.notifyLowStock`), E-wallet/card (`PaymentGateway` + Simulated/PayMongo adapters, 30s wait with instant wakeup, `PENDING_PAYMENT` recovery, `POST /sales/{id}/payments/reopen` switch to cash, signed `POST /webhooks/payment`, dev `POST /dev/payments/{ref}/simulate`).
  - `ReceiptsModule`: `GET /sales/{id}/receipt?reprint=true|false` (`REPRINT` marker + `RECEIPT_REPRINT` audit, no cost prices); printable `ReceiptView`, thermal 58/80mm `@media print` CSS, Receipt Reprint list (`/pos/receipts`) & detail (`/pos/receipts/[id]`), POS Pay dialog + completion receipt modal.
- Tests (Jest, mocked Prisma): guards, password, auth, users, products, categories, barcode (+gateway), stock service, inventory service, schemas, SMS, sequences, dates, env, totals, sales service, void requests, shifts service, payments service, payment gateway/signatures, receipts service.

## 8. Pending Features
FR-26..FR-30 + admin audit log viewer (`FR-29`). Next: **Milestone 7 (Reports, Audit Logs, Settings, Discount Codes admin)**. Cross-milestone dependencies: `milestone_plan.md`.

## 9. Database Tables (schema.prisma — 18 models)
18 models in `schema.prisma`: users, categories, suppliers, products, barcode_lookups(+), stock_ins(+), stock_in_items(+), stock_movements, discount_codes(+), sales, sale_items, payments, void_requests, shifts, sms_logs, audit_logs, settings, sequences(+). Details/ERD/lifecycle: `database_design.md`.
Migrations so far: `init` (M1) and the hand-made `stock_qty_check` (CHECK `stock_qty >= 0`, M3). M4, M5, and M6 added **no** schema change.
Tables actively written by code: all 18 models are now used (M6 activated `payments` and `shifts`).

## 10. API Endpoints
Implemented (`/api/v1`), all JWT-protected unless marked public:
- health: `GET /health` (public)
- auth: `POST /auth/login` (public, 10/min/IP), `POST /auth/refresh`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/change-password`
- users (ADMIN): `GET/POST /users`, `GET/PATCH /users/{id}`
- catalog (ADMIN, INVENTORY): `GET/POST /categories`, `PATCH /categories/{id}`, `GET/POST /suppliers`, `PATCH /suppliers/{id}`
- products: `GET /products`, `GET /products/{id}` (all roles; cashier: no cost, no archived); `POST /products`, `PATCH /products/{id}`, `GET /products/lookup/{barcode}` (ADMIN, INVENTORY)
- stock: `POST /stock/in` (INVENTORY only), `POST /stock/adjustments` (ADMIN, INVENTORY), `GET /stock/levels` (all roles), `GET /stock/movements` (ADMIN, INVENTORY)
- sms: `GET /sms-logs` (ADMIN)
- shifts (CASHIER): `GET /shifts/current`, `POST /shifts/open`, `POST /shifts/close`
- sales (CASHIER): `POST /sales`, `GET /sales/current`, `GET /sales`, `PATCH /sales/{id}`, `POST /sales/{id}/void-requests`; `GET /sales/{id}` (CASHIER own, ADMIN any)
- payments: `POST /sales/{id}/payments`, `POST /sales/{id}/payments/reopen` (CASHIER); `POST /webhooks/payment` (`@Public()`, HMAC-SHA256); `POST /dev/payments/{ref}/simulate` (CASHIER, ADMIN; disabled in live mode)
- receipts (CASHIER): `GET /sales/{id}/receipt?reprint=`
- void requests: `GET /void-requests` (ADMIN all, CASHIER own), `PATCH /void-requests/{id}` (ADMIN)
- discounts: `GET /discount-codes/validate?code=` (CASHIER, ADMIN)
Planned (M7): `api_design.md`.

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
- **BRL-10** E-wallet/card: sale `PENDING_PAYMENT` until provider confirms (API response or HMAC-signed webhook); wait max 30 s then payment `PENDING` (cashier retries, switches to cash via `reopen`, or cancels). Only provider reference stored — no card/wallet data.
- **BRL-11** Low-stock SMS when stock <= reorder level after a sale or adjustment; max one per product per day (`sms_logs` unique productId+alertDate); SMS timeout 10 s -> status PENDING and retried; never blocks the sale.
- **BRL-12** Void/refund needs reason; cashier requests, admin approves/rejects; e-wallet/card refunds are only *recorded* (money returned outside the system).
- **BRL-13** (M6) One open shift per cashier; sales require an open shift (`NO_OPEN_SHIFT`). `expectedCash = openingCash + Σ cash PAID payments on shift sales − Σ cash PAID payments on shift sales whose status became VOIDED/REFUNDED`; `difference = counted − expected`. Closing refused while `OPEN`, `HELD`, or `PENDING_PAYMENT` sales exist.
- **BRL-14** Session auto-expires after 15 min inactivity.
- **BRL-15** Audit log entries for: login, price change, stock adjustment, sale completed, void, refund, account change, shift open/close, receipt reprint, void approval/rejection (+ settings change in M7).
- **BRL-16** Passwords bcrypt-hashed (cost 10+); API keys only in server env.
- **BRL-17** Reprinted receipts carry the word `REPRINT`; reprints are audited (`RECEIPT_REPRINT`).
- **BRL-18** Cashier sees only own sales/shifts/void requests/receipts.
- **BRL-19..31** (M4/M5 stock, SMS, cart, discount, void-request rules — unchanged).
- **BRL-32** (M6) Payment completion deducts stock in ascending `productId` order inside the same transaction as payment creation/update and sale `COMPLETED` update; `SmsService.notifyLowStock` runs only after commit.
- **BRL-33** (M6) `POST /webhooks/payment` verifies HMAC-SHA256 signature (`Paymongo-Signature` or `X-Webhook-Signature`) over raw request body and is idempotent on duplicate deliveries.

## 13. Known Issues / Open Questions
1. M6 code was authored without running `npm test`/`npm run build` in the target workspace; owner verifies M6 locally before committing.
2. SRS §5.2 (Express/Bootstrap) conflicts with the mandated stack — update the SRS text in M9.
3. SRS endpoint table has PDF-extraction artifacts (`barcode;=`, `to;=`) — real params are `barcode` and `to`.
4. **VAT inclusive vs exclusive** unspecified. Assumed VAT-**exclusive** (BRL-07). Keep totals in one pure function (`sales/totals.ts`).
5. SC/PWD 20% applied to the whole sale (simplification of "qualified purchases") — confirm with instructor.
6. SRS allows only Inventory (not Admin) on `/stock/in`; kept as written.
7. `/health` is public (deliberate ops exception).
8. Stock-in does not change product `costPrice` automatically (pending decision).
9. Quantities are integers (no weights).
10. `mustChangePassword` is enforced by the UI only; consider a server guard in M9.
11. Passwords: min 8, letter + number, max 72. Old tokens stay valid until expiry (15 min) after password change.
12. Throttling is in-memory per process; set `trust proxy` behind a reverse proxy (M9).
13. Last-admin check is not race-proof under concurrent requests.
14. `bcryptjs` used instead of native `bcrypt`.
15. CHECK constraint migration (`stock_qty_check`) must be applied on new databases.
16. Open Food Facts category text is only a hint; products start with stock 0.
17. `LIKE %x%` search is fine for store scale.
18. **SMS alert number can only be set in the DB until the Settings screen (M7):** `UPDATE settings SET sms_alert_number='09171234567' WHERE id=1;`.
19. SMS retry loop is an in-process timer (`setInterval`).
20. `GET /stock/levels` uses two raw SQL queries (update if `products` column names change).
21. Stock-in does not support editing/cancelling a delivery (use adjustments).
22. Live SMS (Semaphore) and live Payment (PayMongo) adapters are written to provider docs but untested against real live credentials; simulation is default.
23. Void/refund is whole-sale only (no partial returns).
24. **Confirm with instructor:** cancelling an unpaid cart (including `PENDING_PAYMENT`) needs no approval (BRL-26).
25. Carts do not reserve stock; two cashiers selling the last unit simultaneously are caught at payment time (`409 INSUFFICIENT_STOCK`).
26. Shift cash drawer subtracts cash voids/refunds of sales belonging to that shift (`BRL-13`); confirm if cross-shift cash refunds should instead be tracked separately.
27. (Resolved M6) Void/refund end-to-end flow can now be tested with M6 paid sales.
28. Transaction numbers are consumed at cart creation (including cancelled carts).
29. Discount code management (create/edit/disable) arrives with FR-30 in M7; until then use seeded `WELCOME5` and `SAVE20`.

## 14. Current Milestone
**Milestone 6 — written, awaiting owner verification.** Commit: `feat(payments): implement checkout and receipt system`. M1–M5 verified and committed by the owner.

## 15. Next Tasks (Milestone 7 — Reports, Audit Logs & Settings, FR-26..30)
1. Verify and commit M6 locally (`npm test`, `npm run build`, manual checks).
2. **ReportsModule (FR-26, FR-27, FR-28):**
   - `GET /reports/daily-sales?date=` (ADMIN): totals by payment method (cash vs e-wallet/card, cashless share for OBJ-06), by cashier, by category, gross/discounts/VAT/net, voided/refunded counts; Manila day boundaries (`common/utils/dates.ts`).
   - `GET /reports/inventory` (ADMIN, INVENTORY): current stock valuation (cost & retail for Admin/Inventory), low-stock & out-of-stock lists, movements summary by date range (`from`, `to`).
   - `GET /reports/top-products?from=&to=` (ADMIN): best-selling & slow-moving products by qty and revenue.
   - CSV and PDF export (`?format=csv|pdf` or `/reports/*.csv|pdf`) for reports (FR-28).
3. **AuditModule viewer (FR-29):** `GET /audit-logs` (ADMIN) with filters (date range, userId, action, entity, pagination).
4. **SettingsModule & DiscountCodesAdmin (FR-30):**
   - `GET /settings`, `PATCH /settings` (ADMIN): storeName, vatRate, defaultReorderLevel, smsAlertNumber; audit `SETTINGS_CHANGED`.
   - `GET/POST/PATCH /discount-codes` (ADMIN): list, create, toggle active, edit value/description; audit changes.
5. **Frontend (M7):** Reports pages (Daily Sales, Inventory Report, Top/Slow Products with CSV/PDF download), Audit Log viewer, Store Settings + Discount Codes management, Dashboard summary cards (today's sales, pending approvals).
6. Tests, docs update, commit `feat(admin): implement reports audit logs and settings`.

## 16. Development Decisions
- D1..D40: see earlier milestones (unchanged).
- D41 (M6): `NestFactory.create(AppModule, { rawBody: true })` captures exact request bytes for HMAC-SHA256 webhook signature verification (`Paymongo-Signature` or `X-Webhook-Signature`).
- D42 (M6): `payCashless` persists `Payment(PENDING)` + `Sale(PENDING_PAYMENT)` before waiting up to `PAYMENT_TIMEOUT_MS`, and uses an in-memory per-`providerRef` waiter set + polling so simulation/webhook callbacks resolve the request immediately without waiting a full poll interval.
- D43 (M6): Added `POST /sales/{id}/payments/reopen` to supersede pending cashless attempts and move `PENDING_PAYMENT` back to `OPEN` when switching to cash; `SalesService.cancel` also cancels unpaid `PENDING_PAYMENT` sales.
- D44 (M6): Shift cash drawer `expectedCash` includes cash `PAID` payments on that shift's sales minus cash `PAID` payments on that shift's sales that became `VOIDED`/`REFUNDED`; e-wallet/card refunds happen outside the drawer (`BRL-12`).
- D45 (M6): `SalesService.current` includes `PENDING_PAYMENT` alongside `OPEN` so reloading the POS browser tab mid-checkout never strands a pending transaction.
- D46 (M6): Thermal 58/80mm printing uses pure CSS `@media print` + `.no-print` + `.receipt-paper` (no external PDF/print library needed for receipts).

## 17. How To Continue Development
1. Read this file, then `milestone_plan.md` and `feature_tracking.md`. Section 6 has the progress snapshot; section 15 is the exact work order.
2. `docker compose up -d`; `npm install`; `npm run db:generate`; `npm run db:migrate`; `npm test`; `npm run build` — fix anything broken before new work.
3. Implement only the current milestone (section 15). Follow the module layout in `architecture.md` section 3. Every endpoint needs `@Roles`/`@AnyRole`, a Zod pipe, Swagger decorators, audit entries where FR-29 applies, and a transaction wherever `database_design.md` says so. Stock quantities change ONLY through `StockService`.
4. Per milestone deliver: objectives, files, tree, code, DB changes, endpoints, test steps, commit message, updated overview.
5. Before ending ANY session (even mid-milestone): update sections 6-15 here, `feature_tracking.md`, and add a `development_log.md` entry.
6. Test accounts used by the owner: `admin` (ADMIN), `inventory1` (INVENTORY_STAFF), `cashier1` (CASHIER).
