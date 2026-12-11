# System Overview (AI HANDOFF FILE — read this first, update after every milestone)

_Last updated: 2026-12-11 · Session 2 · End of Milestone 3_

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
   │     ├─ modules/                 audit/, auth/, users/, categories/, suppliers/, products/, barcode/
   │     │                           (prisma/seed.ts: admin, settings, discount codes, categories; prisma/sql/: CHECK constraint)
   │     └─ health/                  GET /api/v1/health
   └─ web/                 Next.js
      └─ src/app (login, change-password, (app)/dashboard, (app)/admin/users), components (auth-provider, ui/*), app/(app)/inventory/{products,categories-suppliers}, hooks (use-users, use-catalog, use-products), lib (api, session, roles, validation)
```
Module convention for new features: see `architecture.md` §3 (`src/modules/<feature>/...`).

## 6. Feature Status
Per-FR status lives in `feature_tracking.md`. Summary: **M1 (setup), M2 (FR-01..03), M3 (FR-04..07) written; FR-08..FR-30 Not started.** Nothing has been compiled/run by the AI (see Known Issues 1).

## 7. Completed Features
- M1: monorepo, git, docker MySQL, env validation, full Prisma schema, Nest bootstrap (Swagger, Helmet, CORS, SRS error format, Zod pipe), health endpoint.
- M3: categories, suppliers, products (search/filter/paginate, create/edit/archive/restore, unique barcode+SKU, price-change audit, cashier cost hiding), barcode lookup (Open Food Facts adapter + cache + fallback), frontend Products and Categories & Suppliers pages, seed categories, tests.
- M2: JWT auth (login/refresh/me/logout/change-password), global JwtAuthGuard + RolesGuard (default deny), staff account management (FR-03) with last-admin/self-protection, audit service, seed script, bcrypt (bcryptjs), login throttling; frontend login, forced password change, protected role-based shell, 15-min idle logout + sliding refresh, Staff Accounts page; unit tests.

## 8. Pending Features
FR-08..FR-30. Next: Milestone 4 (FR-08..14). Cross-milestone dependencies: `milestone_plan.md`.

## 9. Database Tables (schema.prisma — 18 models)
users, categories, suppliers, products, barcode_lookups(+), stock_ins(+), stock_in_items(+), stock_movements, discount_codes(+), sales, sale_items, payments, void_requests, shifts, sms_logs, audit_logs, settings, sequences(+). Details/ERD: `database_design.md`. **No migration has been generated yet** (no DB access in session 1) — first run `npm run db:migrate -- --name init` and commit the generated `prisma/migrations/`.

## 10. API Endpoints
Implemented (`/api/v1`): `GET /health` (public) · auth: `POST /auth/login` (public, 10/min/IP), `/auth/refresh`, `GET /auth/me`, `/auth/logout`, `/auth/change-password` · users (ADMIN): `GET/POST /users`, `GET/PATCH /users/{id}` · categories & suppliers (ADMIN, INVENTORY): `GET/POST /categories`, `PATCH /categories/{id}`, `GET/POST /suppliers`, `PATCH /suppliers/{id}` · products: `GET /products` + `GET /products/{id}` (all roles), `POST /products`, `PATCH /products/{id}` (ADMIN, INVENTORY), `GET /products/lookup/{barcode}` (ADMIN, INVENTORY).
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
- **BRL-08** Transaction no. `SL-YYYY-000001` from `sequences` (key `SALE-<year>`) inside the transaction; unique. Stock-in ref `SI-YYYY-000001`.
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

## 13. Known Issues / Open Questions
1. **Nothing has been installed or executed.** No network in the authoring environment: `npm install`, `prisma generate/validate`, `next build`, `jest` were never run (M1 and M2). Dependency ranges are best-effort. Fix compile/type/version errors first.
2. SRS §5.2 (Express/Bootstrap) conflicts with mandated stack — update the SRS text.
3. SRS endpoint table has PDF-extraction artifacts (`barcode;=`, `to;=`) — real params are `barcode` and `to`.
4. **VAT inclusive vs exclusive** unspecified. Assumed VAT-**exclusive** (BRL-07). Isolate totals in one function.
5. SC/PWD 20% applied to the whole sale (simplification of "qualified purchases") — confirm.
6. SRS allows only Inventory (not Admin) on `/stock/in`. Kept as written.
7. `/health` is public (NFR-05 allows only login + webhook) — deliberate ops exception.
8. Stock-in does not change product `costPrice` automatically (pending decision).
9. Quantities are integers (no weights).
10. `mustChangePassword` is enforced by the UI only; server still accepts other calls. Consider a guard in M9 hardening.
11. Passwords: min 8, letter + number, max 72. Old tokens remain valid until expiry after a password change (15 min max).
12. Throttling is in-memory per process and keyed by IP; behind a reverse proxy set `trust proxy` at deploy (M9).
13. Last-admin check is not race-proof under concurrent requests (acceptable for 1 owner).
14. SRS says "bcrypt"; implemented with `bcryptjs` (same algorithm/hash format, no native build). Swap in `PasswordService` if the instructor requires the native package.
15. **CHECK constraint migration is manual** (`database_design.md` last section). Until applied, the DB does not enforce `stock_qty >= 0` (service-level conditional updates in M4 still must).
16. Open Food Facts category text is only a hint (not mapped to local categories). Quantities/stock cannot be set when creating a product (always 0) — by design, stock only moves via movements.
17. Products list uses `LIKE %x%` search (fine for hundreds of products; revisit if >50k).

## 14. Current Milestone
**Milestone 3 — complete (unverified locally).** Commit: `feat(products): implement product catalog management`. Previous: M1, M2.

## 15. Next Tasks (Milestone 4 — Inventory control, FR-08..14)
**Milestone 4 — Inventory control (FR-08..14):**
1. Housekeeping first: install, `npm run db:generate`, `npm run prisma:seed`, `npm test`; create the CHECK migration (see `database_design.md`); commit.
2. `InventoryModule`: `StockService` (single place that changes `products.stock_qty`): `increase()`, `decrease()` using conditional `UPDATE ... WHERE stock_qty >= n` inside a caller-supplied `tx`, always writing a `stock_movements` row (`balanceAfter`, `referenceNo`, `userId`). Methods for sale deduct / void restore (FR-10) — wired to sales in M5/M6.
3. FR-08 `POST /stock/in` (INVENTORY only per SRS): supplier, deliveryDate, items[{productId, quantity>0, unitCost}], note; reference `SI-YYYY-000001` from `sequences`; one transaction; reject archived/unknown products; decide whether to update `products.costPrice` (open decision, default: no).
4. FR-09 `POST /stock/adjustments` (ADMIN, INVENTORY): productId, reason enum (DAMAGED/EXPIRED/LOST/COUNT_CORRECTION), signed quantity or counted quantity, required note; audit `STOCK_ADJUSTMENT`; cannot go below 0.
5. FR-11 `GET /stock/levels` (all roles): status In Stock / Low (<= reorderLevel, >0) / Out (0), search + filter by status/category; FR-12 `GET /stock/movements` (ADMIN, INVENTORY): filter product, type, date range, paginated.
6. FR-13 `SmsModule`: `SmsGateway` interface + simulation + Semaphore adapter, 10 s timeout, `sms_logs` with unique (productId, alertDate), retry job (`@nestjs/schedule`) for PENDING; triggered after adjustments (sale trigger added in M6). Number from `settings.smsAlertNumber`.
7. FR-14 helper `StockService.checkAvailability(items)` returning warnings/blocks; enforced by cart endpoints in M5.
8. Frontend: Stock-In form, Stock Adjustment form, Stock Levels (green/orange/red labels per SRS 7.1, search/filter), Stock Movement table; cashier gets Stock Levels only.
9. Tests (concurrency-minded unit tests, negative-stock refusal, SMS once per day), docs, commit `feat(inventory): implement stock management module`.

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

## 17. How To Continue Development
1. Read this file, then `milestone_plan.md` and `feature_tracking.md`.
2. `docker compose up -d`; `npm install`; copy `.env.example` files; `npm run db:generate`; `npm test` — fix anything broken before new work.
3. Implement only the current milestone (§15). Follow module layout in `architecture.md` §3; every endpoint needs `@Roles`, Zod pipe, Swagger decorators, audit where FR-29 applies, and a transaction where `database_design.md` says so.
4. Per milestone deliver: objectives, files, tree, code, DB changes, endpoints, test steps, commit message, updated overview.
5. Before ending ANY session (even mid-milestone): update §6–§15 here, `feature_tracking.md`, and add a `development_log.md` entry listing exactly what is half-done.
