# Development Log

Newest first. One entry per session/milestone.

## 2026-12-14 — Session 3 — Milestone 6 (Payments, receipts, shifts, FR-22..25)
**Done**
- `ShiftsModule`: `GET /shifts/current`, `POST /shifts/open {openingCash}`, `POST /shifts/close {countedCash}` (`FR-25`). One `OPEN` shift per cashier (user-row lock). Computes live `expectedCash = openingCash + cash PAID payments on shift sales − cash PAID payments on shift sales whose status became VOIDED/REFUNDED`, and `difference = countedCash − expectedCash`. Refuses closing while `OPEN`, `HELD`, or `PENDING_PAYMENT` sales exist.
- `SalesService` updated: `create` and `resume` require an open shift (`409 NO_OPEN_SHIFT`) and link `sale.shiftId`; `current` includes `PENDING_PAYMENT` so page reload mid-checkout recovers the pending sale; `cancel` handles unpaid `PENDING_PAYMENT` sales (expires `PENDING` payments); `saleInclude` includes `payments`.
- `PaymentsModule`:
  - `POST /sales/{id}/payments` (`FR-22`, `FR-23`, `FR-10`, `FR-13`): Cash validates `tendered >= total`, computes `changeGiven`, and completes atomically; E-wallet/card uses `PaymentGateway` (`SimulatedPaymentGateway` default, `PaymongoPaymentGateway` when `PAYMENT_MODE=live`), marks sale `PENDING_PAYMENT`, waits up to `PAYMENT_TIMEOUT_MS` (30s) with instant signal wakeup + polling, and deducts stock only once confirmed.
  - Shared atomic `completeSaleTx`: locks sale, deducts stock via `StockService.decrease` in ascending `productId` order (`SALE`), marks payment `PAID`, marks sale `COMPLETED`, audits `SALE_COMPLETED`. Fires `SmsService.notifyLowStock` after commit (`FR-13`, `NFR-08`).
  - `POST /sales/{id}/payments/reopen`: supersedes `PENDING` payment and returns sale to `OPEN` for switching to cash.
  - `POST /webhooks/payment` (`@Public()`, `rawBody: true`, HMAC-SHA256 signature verification via `Paymongo-Signature` or `X-Webhook-Signature`, idempotent).
  - `POST /dev/payments/{ref}/simulate` (disabled when `PAYMENT_MODE=live`).
- `ReceiptsModule` (`FR-24`): `GET /sales/{id}/receipt?reprint=true|false` returns store name, Manila date/time, items (no cost price), totals, payment summary, `REPRINT` marker, and audits `RECEIPT_REPRINT` when `reprint=true`.
- Frontend:
  - Open/Close Shift screen (`/pos/shift`), Receipt Reprint list (`/pos/receipts`), Printable Receipt page (`/pos/receipts/[id]`), reusable `ReceiptView`, thermal 58/80mm `@media print` stylesheet (`globals.css` + `no-print` shell).
  - POS Sale (`/pos`): shift guard banner, enabled Pay button, Cash/E-Wallet/Card Pay dialog (quick cash presets, live change, 30s waiting view with simulation callbacks, timeout retry/switch-to-cash/cancel, inline receipt + print + New Sale).
  - My Sales (`/pos/sales`) updated with `PENDING_PAYMENT` filter, payment column, and Receipt link; Dashboard updated with Cashier Shift card; Sidebar nav updated.
- Unit tests: `shifts.service.spec.ts`, `payments.service.spec.ts`, `payment-gateway.spec.ts`, `receipts.service.spec.ts`, and updated `sales.service.spec.ts`.
- Docs refreshed (`system_overview.md`, `feature_tracking.md`, `api_design.md`, `milestone_plan.md`).

**Not verified:** not compiled/run locally yet (authoring environment did not run `npm install`/`npm test`/`npm run build` against the target folder). Run `npm test` and `npm run build` locally before committing.

**Next:** Milestone 7 (reports, CSV/PDF export, audit log viewer, settings, discount code management).

## 2026-12-11 — Session 2 (cont.) — Milestone 5 (POS sales, FR-15..21)
**Done**
- `SalesModule`: `POST /sales` (cart + `SL-YYYY-000001`; returns the cashier's existing OPEN cart), `GET /sales/current`, `GET /sales`, `GET /sales/{id}`, `PATCH /sales/{id}` with one action per call: ADD_ITEM, SET_QUANTITY, REMOVE_ITEM, CLEAR_ITEMS, APPLY_ID_DISCOUNT (Senior/PWD 20% + ID number), APPLY_CODE, REMOVE_DISCOUNT, HOLD, RESUME, CANCEL.
- `computeTotals` (pure, Decimal, half-up): subtotal, discount, VAT, total — VAT-exclusive assumption isolated in `totals.ts`.
- FR-14 enforced in the cart: zero-stock/archived items blocked (409), "more than available" returns `warnings`.
- Hold/resume: one OPEN cart per cashier (user-row lock); resume refreshes prices (notices), drops archived items and invalid codes.
- FR-21: `POST /sales/{id}/void-requests`, `GET /void-requests`, `PATCH /void-requests/{id}`; approve restores stock for every line (movement VOID/REFUND) + sale VOIDED/REFUNDED + audit in one transaction; reject needs a note; e-wallet/card sales flagged `manualProviderRefund`.
- `GET /discount-codes/validate` (read-only).
- Frontend: POS screen (scan bar, cart, qty +/−, totals, discount dialog, Hold, Clear, Cancel, disabled Pay), Held Sales, My Sales (+ request void/refund), Admin Void/Refund Approvals; sale status badges; nav active-link fix.
- Tests: totals, sales service, void requests, schemas.
- `system_overview.md` refreshed (progress table, BRL-25..31, known issues 23-29, M6 plan).

**Verified & committed by owner.**

**Next:** Milestone 6 (payments, receipts, shifts).

## 2026-12-11 — Session 2 (cont.) — Milestone 4 (Inventory control, FR-08..14)
**Done**
- `StockService` — the only code that changes `products.stock_qty`: `increase`, `decrease` (conditional UPDATE, 409 `INSUFFICIENT_STOCK`), always writes a `stock_movements` row with `balanceAfter`; `checkAvailability` for FR-14.
- `SequenceService` (atomic gap-free numbers: `SI-2026-000001`, `ADJ-...`, later `SL-...`), `common/utils/dates.ts` (Asia/Manila days/years).
- FR-08 `POST /stock/in` (INVENTORY only): supplier, date (not future), items; one transaction; audit `STOCK_IN`.
- FR-09 `POST /stock/adjustments`: reasons DAMAGED/EXPIRED/LOST (must reduce) and COUNT_CORRECTION (signed change or counted quantity); note required; audit `STOCK_ADJUSTMENT`.
- FR-11 `GET /stock/levels` (all roles, no cost price): status labels, search, category + status filter, summary counts. FR-12 `GET /stock/movements`: filters product/type/date range.
- FR-13 `SmsModule`: gateway interface, simulated (default) + Semaphore adapters, `sms_logs` (one alert per product per day via unique key), 10 s timeout, PENDING + in-process retry loop (5 attempts then FAILED), `GET /sms-logs` (admin, addition). Alert after negative adjustments; sale trigger arrives in M6.
- Env validation: live modes require provider keys; `SMS_RETRY_INTERVAL_MS`.
- Frontend: Stock-In, Stock Adjustment, Stock Levels (green/orange/red), Stock Movement, SMS Alerts pages; reusable `ProductPicker` (scan or type) and `StockBadge`; dashboard stock-alert card; menu updated.
- Tests: stock service, inventory service, schemas, SMS service, sequences, dates, env.
- `system_overview.md` fully refreshed with progress snapshot.

**Not verified:** not compiled/run in the authoring environment (no network).

**Manual step for you:** set the SMS alert number (Settings UI arrives in M7): `UPDATE settings SET sms_alert_number='09171234567' WHERE id=1;`

**Next:** Milestone 5 (POS sales).

## 2026-12-11 — Session 2 — Milestone 3 (Products, FR-04..07)
**Done**
- `categories`, `suppliers`, `products` modules (list/create/patch, archive/restore, Zod schemas, roles, Swagger).
- FR-07: unique barcode and SKU with clear 409 codes `DUPLICATE_BARCODE` / `DUPLICATE_SKU`; at least one of barcode/SKU required; barcode = 8-14 digits, SKU uppercased.
- Products list: search (name/barcode/SKU/brand), exact `barcode` filter (for POS scan), category/supplier filter, pagination, archived toggle. Cashiers: non-archived only, **no cost price**.
- Price changes audited (`PRICE_CHANGE`), also `PRODUCT_CREATED/UPDATED/ARCHIVED/RESTORED`.
- `BarcodeModule` (FR-06): gateway interface + Open Food Facts adapter (8 s timeout), `barcode_lookups` cache (hits kept, misses 7 days), existing-product warning, never fails the request when the provider is down (NFR-08).
- Seed: 6 default categories. SQL file for the stock CHECK constraint (`prisma/sql/products_stock_check.sql`).
- Frontend: Products page (search, filter, paging, create/edit dialog with barcode scan/lookup, archive/restore) and Categories & Suppliers page; `errorMessage()` helper, `formatPeso()`.
- Tests: products, categories, barcode service, Open Food Facts gateway, product schemas.

**Not verified:** still not compiled/run in the authoring environment.

**Manual step for you:** create the CHECK-constraint migration (system_overview §15 step 1).

**Next:** Milestone 4 (inventory control).

## 2026-12-10 — Session 1 (cont.) — Milestone 2 (Authentication, FR-01..03)
**Done**
- Global `JwtAuthGuard` + `RolesGuard` (default deny), decorators `@Public @Roles @AnyRole @CurrentUser @ClientIp`.
- `AuthModule`: login (rate-limited 10/min/IP), refresh (sliding 15-min token), me, logout (audited), change-password.
- `UsersModule` (admin only): list, get, create, update (edit, role, deactivate/reactivate, reset password). Rules: no self deactivate/role change, last active admin protected.
- `AuditModule` (`AuditService.log(entry, tx?)`): LOGIN, LOGIN_FAILED, LOGOUT, PASSWORD_CHANGED, ACCOUNT_*, ROLE_CHANGED, PASSWORD_RESET.
- `PasswordService` (bcryptjs, constant-time compare for unknown users), env `JWT_EXPIRES_IN_SECONDS`, `BCRYPT_ROUNDS`.
- `prisma/seed.ts`: first admin, settings row, sample discount codes (WELCOME5, SAVE20).
- Frontend: login, change-password, protected shell with role-based menu, 15-min idle logout + token refresh, staff accounts page (create/edit/deactivate/reset).
- Unit tests: roles guard, password service, auth service, users service + schemas, env.

**Not verified:** still no network in the authoring environment, so nothing was installed, compiled or executed. Run `npm install`, `npm run db:generate`, `npm test`, `npm run build` and fix issues first.

**No schema change** — no new migration needed for M2.

**Next:** Milestone 3 (products, categories, suppliers, barcode lookup).

## 2026-12-10 — Session 1 — Milestone 1 (Project setup)
**Done**
- Read SRS v1.0 (Nov 21, 2026) and BRD v1.0 (Nov 26, 2026); extracted FR-01..30, NFR-01..11, BR-01..18.
- Wrote planning docs (architecture, database, API, roles, tracking, milestones, system_overview).
- Monorepo (`apps/api`, `apps/web`), docker-compose MySQL 8, Prisma schema covering all SRS §7.4 tables.
- NestJS skeleton: env validation (Zod), Prisma module, SRS-format exception filter, Zod pipe, health endpoint, Swagger, Helmet, CORS, unit tests.
- Next.js 15 skeleton: Tailwind 3.4, ShadCN config + Button/Card, TanStack Query provider, status page calling `/health`.

**Not verified:** the authoring environment had no network, so `npm install`, `prisma generate`, `next build` and `jest` were **not run**. First action next session: run them and fix any version/type issues (see system_overview → Known Issues).

**Decisions:** see system_overview §16.

**Next:** Milestone 2 (auth).
