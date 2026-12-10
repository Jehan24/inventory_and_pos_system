# System Overview (AI HANDOFF FILE — read this first, update after every milestone)

_Last updated: 2026-12-10 · Session 1 · End of Milestone 1_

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
   │     ├─ app.module.ts            ConfigModule(Zod env) + PrismaModule + HealthModule
   │     ├─ config/env.ts            Zod env schema
   │     ├─ prisma/                  global PrismaService
   │     ├─ common/filters/          AllExceptionsFilter -> {error:{code,message}}
   │     ├─ common/pipes/            ZodValidationPipe
   │     └─ health/                  GET /api/v1/health
   └─ web/                 Next.js
      └─ src/app (layout, providers, page), lib (api.ts, utils.ts), components/ui (button, card)
```
Module convention for new features: see `architecture.md` §3 (`src/modules/<feature>/...`).

## 6. Feature Status
Per-FR status lives in `feature_tracking.md`. Summary: **M1 done (infrastructure only); FR-01..FR-30 all Not started.**

## 7. Completed Features
- Monorepo, git, docker MySQL, env validation, Prisma schema (all tables), Nest bootstrap (Swagger, Helmet, CORS, global error format, Zod pipe), health endpoint + unit tests, Next.js shell with TanStack Query + ShadCN base, all planning docs.

## 8. Pending Features
FR-01..FR-30 (see `milestone_plan.md`). Next: Milestone 2 (FR-01..03).

## 9. Database Tables (schema.prisma — 18 models)
users, categories, suppliers, products, barcode_lookups(+), stock_ins(+), stock_in_items(+), stock_movements, discount_codes(+), sales, sale_items, payments, void_requests, shifts, sms_logs, audit_logs, settings, sequences(+). Details/ERD: `database_design.md`. **No migration has been generated yet** (no DB access in session 1) — first run `npm run db:migrate -- --name init` and commit the generated `prisma/migrations/`.

## 10. API Endpoints
Implemented: `GET /api/v1/health`. Planned (27 SRS endpoints + additions): `api_design.md`.

## 11. Authentication Flow (planned, M2)
1. `POST /auth/login {username,password}` -> bcrypt compare, user must be `isActive` -> JWT (claims `sub`, `role`, `username`; TTL 15 min) + user object. Audit `LOGIN`.
2. Client sends `Authorization: Bearer`. Global `JwtAuthGuard` (opt-out via `@Public()`), then `RolesGuard` using `@Roles()`; missing `@Roles` on a protected handler = deny.
3. FR-02: frontend calls `POST /auth/refresh` on user activity (sliding token); after 15 min idle the token expires and the client redirects to login.
4. Deactivated users are rejected on every request (guard re-checks `isActive`).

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
1. **Nothing has been installed or executed.** Session 1 had no network: `npm install`, `prisma generate/validate`, `next build`, `jest` were never run. Dependency ranges are best-effort (`^` majors); fix any type/version errors first thing.
2. SRS §5.2 (Express/Bootstrap) conflicts with mandated stack — update the SRS text to NestJS/Next.js.
3. SRS endpoint table has PDF-extraction artifacts (`barcode;=`, `to;=`) — real params are `barcode` and `to`.
4. **VAT inclusive vs exclusive** is unspecified. Assumed prices are VAT-**exclusive** (BRL-07). Confirm with owner; the totals function must be isolated so this is a one-place change.
5. SC/PWD 20% applied to the whole sale (simplification of "qualified purchases"); real rule excludes VAT on qualified items — confirm.
6. SRS lists Inventory only for `/stock/in`; Admin is not allowed there by the matrix. Kept as written.
7. `/health` is public (NFR-05 says only login + webhook are public) — deliberate exception for ops; remove or protect if the instructor objects.
8. Stock-in does not change product `costPrice` automatically (decision pending).
9. Quantities are integers (no fractional/weight items).

## 14. Current Milestone
**Milestone 1 — complete (unverified locally).** Commits: `docs: add architecture planning documents`, `feat: initialize project structure`.

## 15. Next Tasks (Milestone 2 — Authentication, FR-01..03)
1. Run & fix install/generate/test (Known Issue 1); create init migration; commit it.
2. Add deps: `@nestjs/jwt @nestjs/passport passport passport-jwt bcrypt` (+ `@types/passport-jwt @types/bcrypt`), `@nestjs/schedule` later.
3. `AuthModule`: login, refresh, me; `JwtStrategy`; global `JwtAuthGuard`; `RolesGuard`; decorators `@Public @Roles @CurrentUser`; mark `/health` `@Public()`.
4. `UsersModule`: POST /users, GET /users, PATCH /users/{id} (edit, deactivate, reset password, role); prevent deactivating last admin.
5. `AuditModule` (global `AuditService.log`) — write LOGIN and ACCOUNT_* entries.
6. Prisma seed: first admin (`admin` / env-provided password, `mustChangePassword`), default `settings` row (id 1), sample discount codes.
7. Frontend: login page, auth context (token in memory + sessionStorage), role-based nav shell, idle-timeout (15 min) + refresh-on-activity, protected route wrapper.
8. Tests: auth service, roles guard, users service, e2e login. Update tracking docs, this file, dev log. Commit `feat(auth): implement JWT authentication and role management`.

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

## 17. How To Continue Development
1. Read this file, then `milestone_plan.md` and `feature_tracking.md`.
2. `docker compose up -d`; `npm install`; copy `.env.example` files; `npm run db:generate`; `npm test` — fix anything broken before new work.
3. Implement only the current milestone (§15). Follow module layout in `architecture.md` §3; every endpoint needs `@Roles`, Zod pipe, Swagger decorators, audit where FR-29 applies, and a transaction where `database_design.md` says so.
4. Per milestone deliver: objectives, files, tree, code, DB changes, endpoints, test steps, commit message, updated overview.
5. Before ending ANY session (even mid-milestone): update §6–§15 here, `feature_tracking.md`, and add a `development_log.md` entry listing exactly what is half-done.
