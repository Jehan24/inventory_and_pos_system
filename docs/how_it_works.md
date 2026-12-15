# How the Inventory & POS System Works (Milestone-by-Milestone Guide)

This document explains **what each milestone built** and **how the system works end-to-end** in plain, practical terms for development handoff and project defense.

---

## 1. Big Picture Architecture

```
Browser (Next.js 15 + React + TanStack Query + Tailwind/ShadCN)
   │  HTTPS / JSON (Authorization: Bearer <JWT>)
   ▼
NestJS REST API (/api/v1, Swagger at /api/docs)
   ├─ Global Guards: JwtAuthGuard -> RolesGuard (default deny)
   ├─ Validation: ZodValidationPipe + AllExceptionsFilter ({ error: { code, message, details? } })
   ├─ PrismaService -> MySQL 8 (18 tables + CHECK stock_qty >= 0)
   └─ Server-side External Adapters (API keys never leave the server):
       ├─ BarcodeLookupGateway -> Open Food Facts (cached in barcode_lookups)
       ├─ SmsGateway           -> Simulated (default) or Semaphore PH
       └─ PaymentGateway       -> Simulated (default) or PayMongo
```

Every business operation runs on the backend inside **database transactions** when multiple tables must stay in sync, uses **Asia/Manila (`UTC+8`)** for daily boundaries and reference years, and uses **`Prisma.Decimal(12,2)`** (never floating-point JS math) for money.

---

## 2. Milestone-by-Milestone Breakdown

### Milestone 1 — Project Foundation, Schema & Monorepo
**Goal:** Establish the workspace, database schema, environment validation, and API/Web skeletons.

- **Monorepo (`npm workspaces`):**
  - `apps/api`: NestJS 11 REST API under `/api/v1` with Swagger at `/api/docs`, Helmet security headers, CORS, and `AllExceptionsFilter` normalizing every error into `{ error: { code, message, details? } }`.
  - `apps/web`: Next.js 15 App Router frontend with Tailwind 3.4, ShadCN primitives (`Button`, `Card`, `Input`, `Dialog`, `Table`, `Badge`, `Select`), and TanStack Query v5.
  - `docker-compose.yml`: Local MySQL 8 container (`inventory_pos`).
- **Database (`apps/api/prisma/schema.prisma`):** Models all 18 tables upfront (`users`, `categories`, `suppliers`, `products`, `barcode_lookups`, `stock_ins`, `stock_in_items`, `stock_movements`, `discount_codes`, `sales`, `sale_items`, `payments`, `void_requests`, `shifts`, `sms_logs`, `audit_logs`, `settings`, `sequences`).
- **Environment validation (`src/config/env.ts`):** Validates all required env vars with Zod at boot; live SMS/Payment modes refuse to boot without their API keys.
- **Health endpoint:** `GET /api/v1/health` checks API liveness and MySQL connectivity (`SELECT 1`).

---

### Milestone 2 — Accounts, Authentication & Role Access (`FR-01`, `FR-02`, `FR-03`)
**Goal:** Secure login, role-based access control, automatic idle logout, and staff account management.

- **How authentication works:**
  1. `POST /auth/login` lowercases the username and runs `bcryptjs` comparison (even on unknown usernames to prevent timing leaks). Deactivated accounts get `403 ACCOUNT_DEACTIVATED`; wrong credentials get a generic `401`.
  2. Server signs a **15-minute JWT** (`{ sub, username, role }`) and writes a `LOGIN` (or `LOGIN_FAILED`) row in `audit_logs`.
  3. On every protected request, `JwtAuthGuard` verifies the token and `JwtStrategy.validate` **re-reads the user from MySQL** so deactivating a user or changing their role takes effect immediately.
  4. `RolesGuard` enforces **default deny**: every handler must declare `@Roles(...)` or `@AnyRole()`, except `@Public()` routes (`login`, `health`, `webhooks/payment`).
- **How 15-minute auto-logout works (`FR-02`):**
  - On the frontend (`auth-provider.tsx`), user clicks/keypresses keep the session alive by calling `POST /auth/refresh` at most once every 3 minutes. If the user is idle for 15 minutes, the frontend logs out (`POST /auth/logout`) and redirects to `/login?reason=idle`.
- **Staff Accounts (`FR-03`):**
  - Admin creates staff accounts (`/admin/users`), sets roles (`ADMIN`, `INVENTORY_STAFF`, `CASHIER`), edits details, resets passwords, or deactivates/reactivates accounts.
  - New or reset accounts have `mustChangePassword = true` and are redirected to `/change-password` on login.
  - **Protections:** An admin cannot deactivate themselves, change their own role, or deactivate the last active admin (`409 SELF_MODIFICATION` / `LAST_ADMIN`).

---

### Milestone 3 — Product Catalog, Categories, Suppliers & Barcode Lookup (`FR-04` to `FR-07`)
**Goal:** Maintain an accurate, duplicate-free product catalog with Open Food Facts barcode pre-fill.

- **Categories & Suppliers (`FR-05`):** CRUD + soft-archive (`archived = true`). Categories cannot be archived while active products still belong to them (`409 CATEGORY_IN_USE`). No hard deletes preserve historical sales/deliveries.
- **Products (`FR-04`, `FR-07`):**
  - Every product requires **at least one** of `barcode` (8–14 digits) or `sku` (auto-uppercased `[A-Z0-9._-]`). Both are unique (`409 DUPLICATE_BARCODE` / `DUPLICATE_SKU`).
  - Price changes (`sellingPrice` / `costPrice`) automatically write a `PRICE_CHANGE` entry in `audit_logs`.
  - **Privacy rule:** Cashiers never receive `costPrice` and cannot see archived products.
  - Products always start at `stockQty = 0` — stock only changes through Milestone 4's `StockService`.
- **Barcode Lookup (`FR-06`):**
  - `GET /products/lookup/:barcode` first checks `barcode_lookups` cache, then queries `https://world.openfoodfacts.org/api/v2/product/{barcode}.json` with an 8-second timeout.
  - Hits are cached permanently; misses are cached for 7 days. If Open Food Facts is down or slow, the endpoint still returns HTTP 200 `{ found: false }` so staff can type product details manually without interruption (`NFR-08`).
- **Database integrity:** Migration adds `ALTER TABLE products ADD CONSTRAINT chk_products_stock_nonneg CHECK (stock_qty >= 0)`.

---

### Milestone 4 — Inventory Control & Low-Stock SMS (`FR-08` to `FR-14`)
**Goal:** Guarantee stock accuracy (`>= 98%`) with an immutable movement ledger and automated owner alerts.

- **Single Writer Rule (`StockService`):**
  - **No other service** may modify `products.stock_qty`.
  - `StockService.increase` and `StockService.decrease` run inside the caller's Prisma transaction, update `stock_qty`, and immediately insert a signed `stock_movements` row (`STOCK_IN`, `SALE`, `VOID`, `REFUND`, `ADJUSTMENT`) storing `balanceAfter` and `referenceNo`.
  - `StockService.decrease` uses a conditional SQL update (`UPDATE products SET stock_qty = stock_qty - n WHERE id = ? AND stock_qty >= n`). If 0 rows update, it throws `409 INSUFFICIENT_STOCK` and rolls back the transaction. Multi-item operations sort by `productId ASC` to avoid deadlocks.
- **Gap-Free Numbering (`SequenceService`):** Generates `SI-YYYY-000001` (Stock-In), `ADJ-YYYY-000001` (Adjustments), and `SL-YYYY-000001` (Sales) using row locks in `sequences` keyed by Manila year.
- **Stock-In (`FR-08`):** `INVENTORY_STAFF` records supplier deliveries (`POST /stock/in`); delivery date cannot be in the future; increases stock and audits `STOCK_IN`.
- **Stock Adjustments (`FR-09`):** `DAMAGED`, `EXPIRED`, `LOST` (must decrease stock) or `COUNT_CORRECTION` (accepts a signed delta or a physical `countedQuantity`), with a required note (`>= 3` chars).
- **Stock Levels & Movements (`FR-11`, `FR-12`):** `GET /stock/levels` classifies items as `IN_STOCK` (`qty > reorderLevel`), `LOW_STOCK` (`0 < qty <= reorderLevel`), or `OUT_OF_STOCK` (`qty <= 0`). `GET /stock/movements` filters history by product, type, and Manila date range.
- **Low-Stock SMS (`FR-13`):**
  - After negative adjustments (M4) and completed sales (M6), `SmsService.notifyLowStock` runs **after the transaction commits** so SMS errors never fail a sale (`NFR-08`).
  - Unique constraint `(product_id, alert_date)` in `sms_logs` enforces **at most 1 SMS per product per Manila calendar day**.
  - Default `SMS_MODE=simulation` logs `SENT`; `SMS_MODE=live` sends via Semaphore (10s timeout). Failures stay `PENDING` and `SmsRetryScheduler` retries up to 5 times before marking `FAILED`.
- **Availability Helper (`FR-14`):** `StockService.checkAvailability` blocks `OUT_OF_STOCK`/`ARCHIVED` items and warns on `EXCEEDS_STOCK`.

---

### Milestone 5 — POS Sales Workflow & Void/Refund Requests (`FR-15` to `FR-21`)
**Goal:** Fast scanner-first checkout cart, exact tax/discount calculations, hold/resume, and owner-controlled voids/refunds.

- **One Open Cart per Cashier:**
  - `POST /sales` locks the cashier's user row, verifies an open shift (wired in M6), and either returns their existing `OPEN` cart or creates one with `SL-YYYY-000001`.
  - Reloading `/pos` calls `GET /sales/current` and restores the active cart.
- **Single-Endpoint Cart Actions (`PATCH /sales/:id`):**
  - Actions: `ADD_ITEM`, `SET_QUANTITY`, `REMOVE_ITEM`, `CLEAR_ITEMS`, `APPLY_ID_DISCOUNT`, `APPLY_CODE`, `REMOVE_DISCOUNT`, `HOLD`, `RESUME`, `CANCEL`.
  - Every response returns the **complete updated sale + warnings + notices**, so the frontend never computes money locally.
  - Line items snapshot `productName`, `barcode`, `unitPrice`, and `unitCost` when added.
- **Totals & Discounts (`FR-17`, `FR-18`):**
  - Pure `computeTotals()` in `sales/totals.ts` uses `Prisma.Decimal` with `ROUND_HALF_UP`:
    - `subtotal = Σ (unitPrice × quantity)`
    - `discount`: `SENIOR_CITIZEN` / `PWD` = 20% (requires `idNumber`), or active `DiscountCode` (`PERCENT` or `FIXED` capped at subtotal). One discount per sale.
    - `vatable = subtotal − discount`
    - `vat = round2(vatable × vatRate / 100)` (VAT-exclusive assumption, snapshotted from `settings.vatRate`)
    - `total = vatable + vat`
- **Hold / Resume / Cancel (`FR-20`):**
  - `HOLD` pauses a cart with `>= 1` item (`HELD`). `RESUME` checks no other cart is open, refreshes selling prices/names (adding `notices` if prices changed), removes archived products, drops inactive codes, and recalculates totals.
  - `CANCEL` closes unpaid (`OPEN` / `HELD` / `PENDING_PAYMENT`) carts directly without admin approval because no stock or money has moved.
- **Void / Refund Workflow (`FR-21`):**
  - Cashiers request `VOID` or `REFUND` with a reason on `COMPLETED` sales (`POST /sales/:id/void-requests`).
  - Admin approves or rejects on `/admin/approvals` (`PATCH /void-requests/:id`). Approval runs in one transaction: restores all line quantities via `StockService.increase` (`VOID` or `REFUND` movement), updates sale status to `VOIDED`/`REFUNDED`, flags e-wallet/card payments `manualProviderRefund`, and writes audit logs.

---

### Milestone 6 — Shifts, Payments & Receipts (`FR-22` to `FR-25`, plus `FR-10`, `FR-13`)
**Goal:** Complete checkout with cash or cashless payments, atomic stock deduction, printable receipts, and cash-drawer reconciliation.

- **Cashier Shifts (`FR-25`):**
  - `POST /shifts/open` records `openingCash` (one `OPEN` shift per cashier). Sales cannot start or resume without an open shift (`409 NO_OPEN_SHIFT`).
  - `POST /shifts/close` refuses if the cashier still has `OPEN`, `HELD`, or `PENDING_PAYMENT` sales (`409 UNFINISHED_SALES_EXIST`).
  - Expected drawer math:
    `expectedCash = openingCash + Σ (CASH PAID payments in shift) − Σ (CASH PAID payments in shift whose sale was VOIDED or REFUNDED)`
    `difference = countedCash − expectedCash`.
- **Cash Checkout (`FR-22`):**
  - `POST /sales/:id/payments { method: 'CASH', tendered }` validates `tendered >= total`, computes `changeGiven`, and runs `completeSaleTx`.
- **E-Wallet / Card Checkout (`FR-23`, `NFR-03`, `NFR-06`):**
  - `POST /sales/:id/payments { method: 'EWALLET' | 'CARD' }` validates stock first, calls `PaymentGateway.createIntent` (`SimulatedPaymentGateway` or `PaymongoPaymentGateway`), saves `Payment(PENDING)` with only `providerRef` + `checkoutUrl`, and sets sale to `PENDING_PAYMENT`.
  - Waits up to `PAYMENT_TIMEOUT_MS` (30 seconds) using instant per-reference waiter wakeups + polling.
  - In simulation mode, the cashier can click **Simulate Paid** / **Simulate Failed** (`POST /dev/payments/:ref/simulate`). In live mode, PayMongo confirms via signed `POST /webhooks/payment` (HMAC-SHA256 verified over `rawBody`, idempotent).
  - If 30s passes without confirmation, payment remains `PENDING` and the cashier can **Retry**, **Switch to Cash** (`POST /sales/:id/payments/reopen`), or **Cancel Sale**.
- **Atomic Completion (`FR-10`, `FR-13`, `NFR-09`):**
  - `completeSaleTx` locks the sale, deducts every item via `StockService.decrease` (ascending `productId`), marks payment `PAID`, marks sale `COMPLETED`, and audits `SALE_COMPLETED` — all in one transaction.
  - Immediately after commit, `SmsService.notifyLowStock` checks if any sold product dropped to/below its reorder level.
- **Receipts & Reprints (`FR-24`):**
  - `GET /sales/:id/receipt?reprint=true|false` formats the store name, Manila timestamp, items (no cost price), discount, VAT, total, and payment details.
  - Reprints display `*** REPRINT ***` and record `RECEIPT_REPRINT` in `audit_logs`. Frontend `/pos/receipts` and `/pos/receipts/[id]` include a thermal 58/80mm `@media print` stylesheet.

---

### Milestone 7 — Reports, Exports, Audit Viewer & Settings (`FR-26` to `FR-30`)
**Goal:** Give the owner daily financial visibility, inventory valuation, product performance, full audit traceability, and self-service store configuration.

- **Daily Sales Report (`FR-26`, `OBJ-05`, `OBJ-06`):**
  - `GET /reports/daily-sales?date=YYYY-MM-DD` (Admin): summarizes `COMPLETED` sales for that Manila calendar day with breakdowns **by payment method** (including `cashlessSharePercent` for OBJ-06), **by cashier**, **by category**, estimated gross profit (`netExVat − estimatedCost`), average checkout duration (`OBJ-01`), and approved voids/refunds.
- **Inventory Report (`FR-27`):**
  - `GET /reports/inventory?from=&to=` (Admin & Inventory Staff): computes total active units, stock status counts, **total cost value**, **total retail value**, low/out-of-stock table, and `stock_movements` totals grouped by movement type over the date range.
- **Top & Slow Products + CSV/PDF Export (`FR-28`):**
  - `GET /reports/top-products?from=&to=&limit=` (Admin): ranks best-selling items (`unitsSold DESC`) and slow-moving items (`unitsSold ASC`, including active products with `0` sales).
  - All 3 reports export directly as **CSV** (UTF-8 BOM + formula-injection safe) and **PDF** (valid multi-page PDF 1.4 generated server-side without heavy external binaries) via `?format=csv|pdf` or `.csv`/`.pdf` endpoints.
- **Audit Log Viewer (`FR-29`):**
  - `GET /audit-logs` (Admin) filters by keyword, action type, user, entity, and Manila date range, with pagination on `/admin/audit-logs`.
- **Store Settings & Discount Codes (`FR-30`):**
  - `GET/PATCH /settings` (Admin) updates `storeName`, `vatRate`, `defaultReorderLevel`, and `smsAlertNumber` (auditing `SETTINGS_CHANGED` with before/after values).
  - `GET/POST/PATCH /discount-codes` (Admin) creates, edits, and enables/disables store promo codes (`DISCOUNT_CODE_CREATED` / `DISCOUNT_CODE_UPDATED`).

---

### Planned Next: Milestones 8 & 9
- **Milestone 8 — Testing:** Expand Jest unit + Supertest e2e integration coverage across critical transactions (auth, stock race conditions, checkout/webhook idempotency, void restore, reports) and verify NFR response targets.
- **Milestone 9 — Final Documentation & Deployment Polish:** Update SRS §5.2 notes, add server-side `mustChangePassword` guard + `trust proxy` hardening if needed, Swagger review, and MySQL backup/restore runbook (`mysqldump`, `NFR-10`).

---

## 3. End-to-End Flow Cheat Sheet ("Life of a Transaction")

1. **Setup (`Admin`):** Configures store name, VAT (12%), and SMS number in **Settings**; creates staff users (`inventory1`, `cashier1`).
2. **Receiving (`Inventory Staff`):** Adds products (optionally pre-filled via Open Food Facts barcode lookup) → records delivery in **Stock-In** (`SI-2026-000001`). `StockService.increase` updates `stock_qty` and logs `STOCK_IN`.
3. **Shift Start (`Cashier`):** Opens shift with `₱1,000.00` in **Open / Close Shift**.
4. **Sale (`Cashier`):** Scans barcodes on **POS Sale** → server creates `SL-2026-000001` linked to the open shift → cashier applies Senior Citizen 20% discount (with ID) or promo code → server computes exact totals.
5. **Payment & Stock Update:**
   - Cash: cashier enters tendered amount → one atomic DB transaction deducts stock (`SALE` movement), saves `PAID` payment, and marks sale `COMPLETED`.
   - E-wallet/Card: sale becomes `PENDING_PAYMENT` → waits up to 30s for simulation callback or PayMongo HMAC webhook → only then deducts stock and marks `COMPLETED`.
6. **Low-Stock Alert:** After commit, if any sold item fell to `<= reorderLevel`, `SmsService` sends at most 1 SMS for that product today and logs it in `sms_logs`.
7. **Receipt / Void / Shift Close:** Cashier prints receipt (reprints stamped `REPRINT` and audited) → if a mistake happened, cashier requests void/refund and Admin approves in **Void / Refund Approvals** (stock restored, cash drawer adjusted) → cashier counts cash and closes shift.
8. **Reporting & Audit (`Admin`):** Views **Daily Sales**, **Inventory**, and **Top/Slow Products** (exporting CSV/PDF) and inspects every action in **Audit Logs**.
