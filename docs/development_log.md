# Development Log

Newest first. One entry per session/milestone.

## 2026-12-15 — Session 4 — Milestone 7 (Reports, Audit Logs, Settings & Guide, FR-26..30)
**Done**
- `ReportsModule`:
  - `GET /reports/daily-sales` (`FR-26`, Admin): daily summary (completed count, gross subtotal, discounts, net ex-VAT, VAT, net sales, estimated cost & gross profit, cashless share %, avg checkout seconds, voided/refunded counts), plus breakdowns by payment method, cashier, and category using `Asia/Manila` day bounds.
  - `GET /reports/inventory` (`FR-27`, Admin + Inventory Staff): active stock snapshot, cost & retail valuation, low/out-of-stock table, and `stock_movements` grouped by type for the selected date range.
  - `GET /reports/top-products` (`FR-28`, Admin): top-selling and slow-moving products (including 0-sales active products) over a date range.
  - `report-export.ts`: dependency-free UTF-8 CSV (with BOM + formula guard) and multi-page PDF 1.4 export via `?format=csv|pdf` and `.csv`/`.pdf` route aliases.
- `AuditModule` (`FR-29`): added `GET /audit-logs` (`AuditController` + `AuditService.list`) with search, action, entity, user, and Manila date range filters, plus `SETTINGS_CHANGED`, `DISCOUNT_CODE_CREATED`, `DISCOUNT_CODE_UPDATED` audit actions.
- `SettingsModule` & `DiscountCodesController` (`FR-30`): `GET/PATCH /settings` (store name, VAT rate, default reorder level, SMS alert number) with before/after audit; `GET/POST/PATCH /discount-codes` for admin promo code management (`DUPLICATE_CODE` 409, percent <= 100%).
- Frontend:
  - `/reports` (Admin 3-tab report view + Inventory Staff inventory report view, CSV/PDF downloads using authenticated `fetch`).
  - `/admin/audit-logs` (search, action filter, date range, paginated table).
  - `/admin/settings` (Store Configuration form + Discount Codes CRUD table & dialogs).
  - `/dashboard` updated with Admin cards for **Today's sales** and **Pending approvals**; sidebar navigation updated.
- Documentation: added `docs/how_it_works.md` explaining Milestones 1–9 and end-to-end system mechanics; updated `system_overview.md`, `feature_tracking.md`, `api_design.md`, `milestone_plan.md`.
- Unit tests: `reports.service.spec.ts`, `report-export.spec.ts`, `audit.service.spec.ts`, `settings.service.spec.ts`, `discount-codes.service.spec.ts`.

**Not verified:** not compiled/run locally yet (`npm test`, `npm run build` must be run by the owner before committing).

**Next:** Milestone 8 (Integration/e2e tests and NFR verification).

## 2026-12-14 — Session 3 — Milestone 6 (Payments, receipts, shifts, FR-22..25)
**Done**
- `ShiftsModule`: `GET /shifts/current`, `POST /shifts/open {openingCash}`, `POST /shifts/close {countedCash}` (`FR-25`). One `OPEN` shift per cashier (user-row lock). Computes live `expectedCash = openingCash + cash PAID payments on shift sales − cash PAID payments on shift sales whose status became VOIDED/REFUNDED`, and `difference = countedCash − expectedCash`. Refuses closing while `OPEN`, `HELD`, or `PENDING_PAYMENT` sales exist.
- `SalesService` updated: `create` and `resume` require an open shift (`409 NO_OPEN_SHIFT`) and link `sale.shiftId`; `current` includes `PENDING_PAYMENT` so page reload mid-checkout recovers the pending sale; `cancel` handles unpaid `PENDING_PAYMENT` sales (expires `PENDING` payments); `saleInclude` includes `payments`.
- `PaymentsModule`: `POST /sales/{id}/payments` (`FR-22` Cash, `FR-23` E-wallet/card with 30s wait), `completeSaleTx` (`FR-10` stock deduction + `FR-13` post-commit SMS), `POST /sales/{id}/payments/reopen`, `POST /webhooks/payment` (`@Public()`, HMAC-SHA256), `POST /dev/payments/{ref}/simulate`.
- `ReceiptsModule` (`FR-24`): `GET /sales/{id}/receipt?reprint=true|false` (`REPRINT` marker + `RECEIPT_REPRINT` audit).
- Frontend: `/pos/shift`, `/pos/receipts`, `/pos/receipts/[id]`, `ReceiptView`, thermal 58/80mm `@media print` CSS, Pay dialog & completion receipt on `/pos`, My Sales & Dashboard updates.
- Tests: `shifts.service.spec.ts`, `payments.service.spec.ts`, `payment-gateway.spec.ts`, `receipts.service.spec.ts`, updated `sales.service.spec.ts`.

**Verified & committed by owner.**

## 2026-12-11 — Session 2 (cont.) — Milestone 5 (POS sales, FR-15..21)
**Done**
- `SalesModule` (`POST /sales`, `GET /sales/current`, `GET /sales`, `GET /sales/{id}`, `PATCH /sales/{id}`), `computeTotals`, FR-14 cart checks, hold/resume, FR-21 void/refund workflow, frontend POS/Held/My Sales/Approvals, unit tests.

**Verified & committed by owner.**

## 2026-12-11 — Session 2 (cont.) — Milestone 4 (Inventory control, FR-08..14)
**Done**
- `StockService`, `SequenceService`, `POST /stock/in`, `POST /stock/adjustments`, `GET /stock/levels`, `GET /stock/movements`, `SmsModule`, frontend Inventory & SMS pages, unit tests.

**Verified & committed by owner.**

## 2026-12-11 — Session 2 — Milestone 3 (Products, FR-04..07)
**Done**
- `categories`, `suppliers`, `products`, `barcode` (Open Food Facts + cache), `stock_qty >= 0` CHECK SQL, frontend Catalog pages, unit tests.

**Verified & committed by owner.**

## 2026-12-10 — Session 1 (cont.) — Milestone 2 (Authentication, FR-01..03)
**Done**
- `JwtAuthGuard`, `RolesGuard`, `AuthModule`, `UsersModule`, `AuditModule` writes, `PasswordService`, `seed.ts`, frontend login/idle-logout/users page, unit tests.

**Verified & committed by owner.**

## 2026-12-10 — Session 1 — Milestone 1 (Project setup)
**Done**
- Planning docs, monorepo (`apps/api`, `apps/web`), docker-compose MySQL 8, Prisma schema (18 models), Nest/Next skeletons.

**Verified & committed by owner.**
