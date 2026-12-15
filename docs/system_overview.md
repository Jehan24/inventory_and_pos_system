# System Overview (AI HANDOFF FILE — read this first, update after every milestone)

_Last updated: 2026-12-15 · Session 4 · End of Milestone 7 (7 of 9 milestones written; all 30 FRs implemented)_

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
├─ docs/                   all handoff documents + how_it_works.md
└─ apps/
   ├─ api/                 NestJS
   │  ├─ prisma/schema.prisma        full schema, 18 models (SRS §7.4 + extras)
   │  └─ src/
   │     ├─ main.ts                  rawBody:true, helmet, CORS, prefix api/v1, Swagger /api/docs, exception filter
   │     ├─ app.module.ts            ConfigModule(Zod env), Prisma, Common, Audit, Auth, Users, Catalog, Inventory, Shifts, Sales, Payments, Receipts, Reports, Settings, Health
   │     ├─ config/env.ts            Zod env schema
   │     ├─ prisma/                  global PrismaService
   │     ├─ common/                  guards (jwt, roles), decorators, filters, pipes, PasswordService, SequenceService, utils/
   │     ├─ modules/                 audit/ (AuditService + AuditController GET /audit-logs), auth/, users/, categories/, suppliers/, products/, barcode/,
   │     │                           inventory/ (StockService, InventoryService, controller), sms/ (gateways, service, retry loop, log endpoint),
   │     │                           shifts/ (ShiftsService, controller),
   │     │                           sales/ (SalesService, totals.ts, VoidRequestsService, DiscountCodesService+Controller),
   │     │                           payments/ (PaymentsService, PaymentGateway + Simulated/PayMongo adapters, webhook + dev simulate controllers),
   │     │                           receipts/ (ReceiptsService, controller),
   │     │                           reports/ (ReportsService, ReportsController, report-export.ts CSV+PDF),
   │     │                           settings/ (SettingsService, SettingsController)
   │     └─ health/                  GET /api/v1/health
   └─ web/                 Next.js
      └─ src/
         ├─ app/           login, change-password, (app)/dashboard, (app)/reports,
         │                 (app)/inventory/{products,categories-suppliers,stock-in,adjustments,stock-levels,movements},
         │                 (app)/pos/{page,shift,held,sales,receipts/page,receipts/[id]/page},
         │                 (app)/admin/{users,sms-logs,approvals,audit-logs,settings}
         ├─ components/    auth-provider, ui/*, product-picker, stock-badge, sale-status-badge, receipt-view
         ├─ hooks/         use-users, use-catalog, use-products, use-inventory, use-sales, use-shifts, use-payments, use-admin, use-debounce
         └─ lib/           api, session, roles, validation, format, utils
```
Module convention for new features: see `architecture.md` §3 (`src/modules/<feature>/...`).

## 6. Feature Status
**Progress snapshot (end of Milestone 7):** 7 of 9 milestones written; all 30 FRs (`FR-01`–`FR-30`) are implemented. M1–M6 verified and committed by the owner; M7 code is packaged for local verification.

| Milestone | Scope | Status |
|---|---|---|
| 1 | Setup, Prisma schema, Nest/Next skeletons, docs | Done (verified by owner) |
| 2 | Auth, roles, staff accounts (FR-01..03) | Done (verified by owner) |
| 3 | Products, categories, suppliers, barcode (FR-04..07) | Done (verified by owner) |
| 4 | Inventory control (FR-08..14) | Done (verified by owner) |
| 5 | POS sales (FR-15..21) | Done (verified by owner) |
| 6 | Payments, receipts, shifts (FR-22..25) | Done (verified by owner) |
| 7 | Reports, audit viewer, settings, discount codes (FR-26..30) | **Written, awaiting owner verification** |
| 8 | Integration (e2e) & unit tests, NFR checks | **Next** |
| 9 | Final documentation & deployment notes | Pending |

**Per-FR status** (full table with BR links: `feature_tracking.md`):
- Done (verified M1–M6): `FR-01..16`, `FR-18..25`.
- Done (awaiting M7 verification): `FR-17` (admin discount code CRUD added), `FR-26..30`.

## 7. Completed Features
- M1–M6: setup, auth, catalog + barcode lookup, inventory control + SMS, POS cart/hold/void-requests, shifts, cash + e-wallet/card checkout + webhook, receipts & reprints.
- M7:
  - `ReportsModule`: `GET /reports/daily-sales` (by payment method, cashier, category, cashless %, gross profit, avg checkout seconds, void/refund totals), `GET /reports/inventory` (valuation, low/out stock, movements summary), `GET /reports/top-products` (top selling & slow moving), plus pure TypeScript CSV and PDF 1.4 export (`?format=csv|pdf` and `.csv`/`.pdf` aliases).
  - `AuditModule`: `GET /audit-logs` (search, action, entity, user, Manila date range filters, pagination).
  - `SettingsModule` & `DiscountCodesController`: `GET/PATCH /settings` (storeName, vatRate, defaultReorderLevel, smsAlertNumber; audited `SETTINGS_CHANGED`), `GET/POST/PATCH /discount-codes` (audited `DISCOUNT_CODE_CREATED` / `DISCOUNT_CODE_UPDATED`).
  - Frontend: `/reports` (3 tabs for Admin, Inventory tab for Inventory Staff, authenticated CSV/PDF download), `/admin/audit-logs`, `/admin/settings` (Store Configuration + Discount Codes CRUD), Dashboard Admin cards (`Today's sales`, `Pending approvals`), updated sidebar nav.
  - Guide doc: `docs/how_it_works.md` explaining Milestones 1–9 and end-to-end mechanics.
- Tests (Jest, mocked Prisma): guards, password, auth, users, products, categories, barcode (+gateway), stock service, inventory service, schemas, SMS, sequences, dates, env, totals, sales service, void requests, shifts service, payments service, payment gateway/signatures, receipts service, reports service, report export (CSV/PDF), audit service, settings service, discount codes service.

## 8. Pending Features
All functional requirements (`FR-01`–`FR-30`) are implemented. Remaining milestones:
- **Milestone 8:** End-to-end integration tests (Supertest against MySQL test DB or full Nest test app), race/concurrency checks, NFR response-time checks.
- **Milestone 9:** Final documentation polish (SRS §5.2 stack alignment, Swagger review, DB backup/restore runbook, optional `mustChangePassword` API guard & `trust proxy`).

## 9. Database Tables (schema.prisma — 18 models)
All 18 models in `schema.prisma` are actively used (`users`, `categories`, `suppliers`, `products`, `barcode_lookups`, `stock_ins`, `stock_in_items`, `stock_movements`, `discount_codes`, `sales`, `sale_items`, `payments`, `void_requests`, `shifts`, `sms_logs`, `audit_logs`, `settings`, `sequences`).
Migrations: `init` (M1) and `stock_qty_check` (CHECK `stock_qty >= 0`, M3). M4–M7 added **no** schema change.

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
- discounts: `GET /discount-codes/validate?code=` (CASHIER, ADMIN); `GET/POST /discount-codes`, `PATCH /discount-codes/{id}` (ADMIN)
- reports: `GET /reports/daily-sales(.csv|.pdf)` (ADMIN), `GET /reports/inventory(.csv|.pdf)` (ADMIN, INVENTORY), `GET /reports/top-products(.csv|.pdf)` (ADMIN)
- audit: `GET /audit-logs` (ADMIN)
- settings: `GET/PATCH /settings` (ADMIN)

## 11. Authentication Flow (implemented in M2)
Unchanged from M2 (15-min JWT + sliding refresh + 15-min idle logout + `mustChangePassword` UI gate).

## 12. Business Rules (authoritative list — implement exactly)
- **BRL-01..33** (M1–M6 rules — unchanged).
- **BRL-34** (M7) Daily sales report counts `COMPLETED` sales by `completedAt` in `Asia/Manila` day boundaries; voids/refunds count previously completed sales whose `voidedAt` falls in that day.
- **BRL-35** (M7) `GET /reports/inventory` includes cost/retail valuation for `ADMIN` and `INVENTORY_STAFF` only; cashiers have no access to reports.
- **BRL-36** (M7) Settings updates (`SETTINGS_CHANGED`) and discount code edits (`DISCOUNT_CODE_CREATED`/`UPDATED`) are audited; percentage discount codes cannot exceed 100%.

## 13. Known Issues / Open Questions
1. M7 code was authored without running `npm test`/`npm run build` in the target workspace; owner verifies M7 locally before committing.
2. SRS §5.2 (Express/Bootstrap) conflicts with the mandated stack — update the SRS text in M9.
3. SRS endpoint table has PDF-extraction artifacts (`barcode;=`, `to;=`) — real params are `barcode` and `to`.
4. **VAT inclusive vs exclusive** unspecified. Assumed VAT-**exclusive** (`sales/totals.ts`).
5. SC/PWD 20% applied to the whole sale — confirm with instructor.
6. SRS allows only Inventory (not Admin) on `/stock/in`; kept as written.
7. `/health` is public (deliberate ops exception).
8. Stock-in does not change product `costPrice` automatically.
9. Quantities are integers (no weights).
10. `mustChangePassword` is enforced by the UI only; consider a server guard in M9.
11. Passwords: min 8, letter + number, max 72. Old tokens stay valid until expiry (15 min) after password change.
12. Throttling is in-memory per process; set `trust proxy` behind a reverse proxy (M9).
13. Last-admin check is not race-proof under concurrent requests.
14. `bcryptjs` used instead of native `bcrypt`.
15. CHECK constraint migration (`stock_qty_check`) must be applied on new databases.
16. Open Food Facts category text is only a hint; products start with stock 0.
17. `LIKE %x%` search is fine for store scale.
18. (Resolved M7) Owner SMS alert number, VAT rate, default reorder level, and store name are now configurable in the UI under **Settings** (`/admin/settings`).
19. SMS retry loop is an in-process timer (`setInterval`).
20. `GET /stock/levels` uses two raw SQL queries.
21. Stock-in does not support editing/cancelling a delivery (use adjustments).
22. Live SMS (Semaphore) and live Payment (PayMongo) adapters are written to provider docs but untested against real live credentials; simulation is default.
23. Void/refund is whole-sale only.
24. Cancelling an unpaid cart (including `PENDING_PAYMENT`) needs no approval (BRL-26).
25. Carts do not reserve stock; concurrency conflicts are caught at payment time (`409 INSUFFICIENT_STOCK`).
26. Shift cash drawer subtracts cash voids/refunds of sales belonging to that shift (`BRL-13`).
27. Transaction numbers are consumed at cart creation.
28. (Resolved M7) Admin discount code management is now live on `/admin/settings`.
29. PDF export uses built-in Helvetica (WinAnsiEncoding), so `₱` renders as `PHP ` inside generated PDFs.

## 14. Current Milestone
**Milestone 7 — written, awaiting owner verification.** Commit: `feat(admin): implement reports audit logs and settings`. M1–M6 verified and committed by the owner.

## 15. Next Tasks (Milestone 8 — Testing)
1. Verify and commit M7 locally (`npm test`, `npm run build`, manual checks).
2. Add Supertest integration / e2e test suite (`apps/api/test/*.e2e-spec.ts`) covering:
   - Auth & role guards (401/403/default deny, login throttling)
   - Product uniqueness + cost hiding for cashiers
   - Atomic stock-in, adjustment, sale deduction, `INSUFFICIENT_STOCK` rollback, and CHECK constraint
   - Hold/resume re-pricing, cash & simulated e-wallet + HMAC webhook idempotency, void/refund restore
   - Shift open/close math & unfinished-sales block
   - Reports, CSV/PDF headers, audit log filters, settings & discount codes
3. Add any missing unit tests (e.g., `ReportsController`, `AuditController`, `SettingsController`, `VoidRequestsController`, or frontend component tests if desired) and verify NFR-01 / NFR-02 timing assertions.
4. Update `system_overview.md`, `feature_tracking.md`, `development_log.md`, and commit `test: add integration and unit tests`.

## 16. Development Decisions
- D1..D46: see earlier milestones (unchanged).
- D47 (M7): Added `AuditController` (`GET /audit-logs`) directly inside the global `AuditModule` and `DiscountCodesService` inside `SalesModule` alongside `GET /discount-codes/validate` to keep routes and DI clean.
- D48 (M7): Implemented pure TypeScript CSV (UTF-8 BOM + formula guard) and PDF 1.4 (`Helvetica` Type1 built-in fonts) generators in `reports/report-export.ts` so exports work cleanly with zero extra npm dependencies (`npm install` needs no new binary packages).
- D49 (M7): Frontend report downloads use authenticated `fetch` + Blob URL (`downloadReport`) instead of direct `<a href>` links so JWT auth (`NFR-05`) remains enforced on `.csv`/`.pdf` endpoints.
- D50 (M7): Added `docs/how_it_works.md` explaining Milestones 1–9 and end-to-end flows for presentation and AI/developer onboarding.

## 17. How To Continue Development
1. Read this file, `how_it_works.md`, `milestone_plan.md`, and `feature_tracking.md`. Section 6 has the progress snapshot; section 15 is the exact work order.
2. `docker compose up -d`; `npm install`; `npm run db:generate`; `npm run db:migrate`; `npm test`; `npm run build` — fix anything broken before new work.
3. Implement only the current milestone (section 15).
4. Before ending ANY session: update sections 6-15 here, `feature_tracking.md`, and add a `development_log.md` entry.
5. Test accounts used by the owner: `admin` (ADMIN), `inventory1` (INVENTORY_STAFF), `cashier1` (CASHIER).
