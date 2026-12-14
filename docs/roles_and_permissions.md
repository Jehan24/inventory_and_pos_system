# Roles and Permissions

Roles: `ADMIN` (Admin/Owner), `INVENTORY_STAFF`, `CASHIER`. Customers do not use the system. Default policy: **deny** unless `@Roles()` allows it.

## Endpoint matrix (from SRS §7.3; additions marked +)
| Endpoint | Admin | Inventory | Cashier | Notes |
|---|:-:|:-:|:-:|---|
| POST /auth/login | public | public | public | |
| GET /auth/me, POST /auth/refresh, /auth/logout, /auth/change-password (+) | Y | Y | Y | any active user |
| POST /users, PATCH /users/{id} | Y | | | FR-03 |
| GET /users (+) | Y | | | |
| GET /products, GET /products/{id} | Y | Y | Y | cashier: non-archived only, **cost price hidden** |
| POST /products, PATCH /products/{id} | Y | Y | | archive via PATCH |
| GET /products/lookup/{barcode} | Y | Y | | FR-06 |
| GET, POST /categories, /suppliers | Y | Y | | PATCH (+) for edit/archive |
| POST /stock/in | | Y | | FR-08 (Admin not listed in SRS) |
| POST /stock/adjustments | Y | Y | | FR-09 |
| GET /stock/movements | Y | Y | | FR-12 |
| GET /stock/levels (+) | Y | Y | Y | FR-11 incl. cashier; no cost prices |
| GET /sms-logs (+) | Y | | | verify FR-13 |
| POST /sales, PATCH /sales/{id}, GET /sales, GET /sales/current | | | Y | cashier owns own sales |
| GET /sales/{id} | Y | | Y | cashier: own only |
| POST /sales/{id}/payments | | | Y | |
| GET /sales/{id}/receipt | | | Y | reprint audited |
| POST /sales/{id}/void-requests | | | Y | |
| GET /void-requests (+) | Y | | Y(own) | |
| GET /discount-codes/validate (+) | Y | | Y | read-only |
| PATCH /void-requests/{id} | Y | | | approve/reject |
| POST /webhooks/payment | public | | | HMAC signature verified |
| POST /shifts/open, /shifts/close | | | Y | |
| GET /reports/daily-sales | Y | | | |
| GET /reports/inventory | Y | Y | | |
| GET /reports/top-products | Y | | | + CSV/PDF export |
| GET /audit-logs | Y | | | |
| GET, PATCH /settings | Y | | | |
| /discount-codes (+) | Y | | read(validate) | FR-17/30 |

Rule: a Cashier can only read/modify sales, shifts and void requests they own. Admin cannot be deactivated by themselves if they are the last active admin.

## Frontend menu visibility
- Cashier: Open Shift, POS Sale, Held Sales, Receipt Reprint, Close Shift, Stock Levels (read).
- Inventory: Products, Categories & Suppliers, Stock-In, Stock Adjustment, Stock Levels, Stock Movement, Inventory Report.
- Admin: Dashboard, Staff Accounts, Void/Refund Approvals, Reports, Audit Log, Settings (+ Inventory screens).
Menus are convenience only; the API enforces permissions.
