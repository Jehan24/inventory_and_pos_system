# Database Design (MySQL 8 via Prisma)

Source of truth: `apps/api/prisma/schema.prisma`. SRS §7.4 tables are all present; extras are marked **(+)**.

## Tables
| Table | Purpose | Key constraints |
|---|---|---|
| users | Staff accounts (FR-01/03) | `username` unique; role enum; `is_active` |
| categories | Product categories (FR-05) | `name` unique; `archived` |
| suppliers | Suppliers (FR-05) | `name` unique; `archived` |
| products | Catalog + stock qty (FR-04/07) | `barcode` unique (nullable), `sku` unique (nullable), `stock_qty >= 0` CHECK, `archived`; at least one of barcode/sku enforced in service |
| barcode_lookups (+) | Cache of Open Food Facts results so a barcode isn't requested twice (SRS 7.2 API 3) | `barcode` unique |
| stock_ins (+) | Delivery header (FR-08) | `reference_no` unique (`SI-YYYY-000001`) |
| stock_in_items (+) | Delivery lines | FK stock_in, product |
| stock_movements | Every stock change (FR-12) | type enum, signed `quantity`, `balance_after`, user, reference no; FK optional to sale/stock_in |
| sales | Sale header (FR-15..21) | `transaction_no` unique; status enum |
| sale_items | Items sold, with price/name snapshots | FK sale, product |
| discount_codes (+) | Admin-defined codes (FR-17/30); separate table so new discount types need no schema change (NFR-11) | `code` unique |
| payments | Payment attempts per sale (FR-22/23) | method, status, provider reference; **never card/wallet details** (NFR-06) |
| void_requests | Void/refund requests (FR-21) | status PENDING/APPROVED/REJECTED |
| shifts | Cashier shifts (FR-25) | one OPEN shift per cashier (service-enforced) |
| sms_logs | SMS audit + retry queue (FR-13) | unique (`product_id`, `alert_date`) = one alert/product/day |
| audit_logs | Key actions (FR-29) | indexed by date, user, action |
| settings | Single-row store settings (FR-30) | `id = 1` |
| sequences (+) | Atomic counters for transaction/reference numbers (FR-19) | PK `key` e.g. `SALE-2026` |

## ERD (simplified)
```mermaid
erDiagram
  users ||--o{ sales : "cashier"
  users ||--o{ shifts : opens
  users ||--o{ stock_movements : performs
  users ||--o{ audit_logs : acts
  categories ||--o{ products : has
  suppliers ||--o{ products : supplies
  suppliers ||--o{ stock_ins : delivers
  stock_ins ||--|{ stock_in_items : contains
  products ||--o{ stock_in_items : received
  products ||--o{ stock_movements : tracked
  products ||--o{ sale_items : sold
  products ||--o{ sms_logs : alerts
  shifts ||--o{ sales : during
  sales ||--|{ sale_items : contains
  sales ||--o{ payments : paid_by
  sales ||--o{ void_requests : has
  sales ||--o{ stock_movements : causes
  discount_codes ||--o{ sales : applied
```

## Rules enforced in the database
- Unique: `users.username`, `products.barcode`, `products.sku`, `sales.transaction_no`, `stock_ins.reference_no`, `discount_codes.code`, `(sms_logs.product_id, sms_logs.alert_date)`.
- Foreign keys on every relation (SRS 7.4). No hard deletes of business records: products/categories/suppliers are **archived**, users are **deactivated**.
- `products.stock_qty >= 0` — Prisma cannot model CHECK constraints, so it is added in a hand-written SQL migration at Milestone 3/4 (`ALTER TABLE products ADD CONSTRAINT chk_products_stock_nonneg CHECK (stock_qty >= 0);`). MySQL 8.0.16+ enforces it.
- Money columns `DECIMAL(12,2)`; percentages `DECIMAL(5,2)`.

## Transaction boundaries (NFR-09)
1. **Complete sale:** lock/validate stock -> create/finish sale + payment(PAID) -> decrement stock -> insert stock_movements -> (after commit) evaluate low-stock SMS.
2. **Stock-in:** stock_in + items + stock increments + movements.
3. **Adjustment:** conditional decrement/increment + movement + audit.
4. **Approve void/refund:** update request + sale status + restore stock + movements + audit.

## Retention / backup
Daily `mysqldump` (documented in M9); records kept >= 3 years (SRS 7.4) — no purge jobs are built.

## Design decisions
- Quantities are integers (units); fractional weights are out of scope.
- Sale line items snapshot name/barcode/price so later price edits never alter history.
- Sale statuses: `OPEN` (+, active cart, internal), `HELD`, `PENDING_PAYMENT`, `COMPLETED`, `VOIDED`, `REFUNDED` (SRS 7.1 lists the last five).
- Stock is only deducted when a sale becomes `COMPLETED` (SRS 7.2: "Stock is deducted only after the payment is confirmed"). Held/open carts do not reserve stock.

## Applying the stock CHECK constraint (do this once, Milestone 3)
Prisma cannot model CHECK constraints, so create an empty migration and paste the SQL:
```bash
cd apps/api
npx prisma migrate dev --create-only --name stock_qty_check
# open prisma/migrations/<timestamp>_stock_qty_check/migration.sql and paste the contents of prisma/sql/products_stock_check.sql
npx prisma migrate dev          # applies it
```
If Prisma answers "Already in sync" and creates no folder, apply it directly instead:
`npx prisma db execute --file prisma/sql/products_stock_check.sql --schema prisma/schema.prisma`
(then fresh databases must run that command again after `migrate deploy`).
Verify: `INSERT`/`UPDATE products SET stock_qty = -1` must fail with "Check constraint 'chk_products_stock_nonneg' is violated".

## Number sequences (`sequences` table)
Key = `<PREFIX>-<year in Asia/Manila>`; value = last number used. Prefixes: `SI` (stock-in `SI-2026-000001`), `ADJ` (adjustments), `SL` (sales, FR-19, from M5). Incremented inside the caller's transaction by `SequenceService`, so a rolled-back transaction does not burn a number.

## Stock integrity (implemented in M4)
`StockService.decrease` runs `UPDATE products SET stock_qty = stock_qty - n WHERE id = ? AND stock_qty >= n`; zero affected rows = 409 `INSUFFICIENT_STOCK`. Every change inserts a `stock_movements` row (`quantity` signed, `balance_after`). The CHECK constraint is a second line of defence.

## Sale lifecycle (implemented in M5, completed in M6)
```
OPEN --HOLD--> HELD --RESUME--> OPEN
OPEN/HELD --CANCEL--> VOIDED            (unpaid: no approval, no stock effect)
OPEN --pay (M6)--> PENDING_PAYMENT (e-wallet/card) --confirmed--> COMPLETED
OPEN --cash (M6)--> COMPLETED           (stock deducted here, one transaction)
COMPLETED --approved void--> VOIDED     (stock restored, movement type VOID)
COMPLETED --approved refund--> REFUNDED (stock restored, movement type REFUND)
```
`sale_items` keep a snapshot of name, barcode, unit price and unit cost. `sales.discount_*` columns hold the discount type, the Senior/PWD ID number or the code reference; `discount_amount`, `vat_amount`, `subtotal` and `total` are recomputed after every cart change by `computeTotals`.
