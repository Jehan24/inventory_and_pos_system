# Feature Tracking & Traceability

Status values: `Not started` | `In progress` | `Done` | `Blocked`. Update after every milestone.

## Functional requirements (SRS §3)

| FR | Module | Requirement | BR | Milestone | Status |
|---|---|---|---|---|---|
| FR-01 | Accounts & Access | Login with username/password; role-based screens and menus | BR-01 | 2 | Done (needs local verification) |
| FR-02 | Accounts & Access | Auto logout after 15 min inactivity | BR-01 | 2 | Done (needs local verification) |
| FR-03 | Accounts & Access | Admin creates/edits/deactivates/resets staff, assigns role | BR-01 | 2 | Done (needs local verification) |
| FR-04 | Product Mgmt | Add/edit/archive products (name, barcode/SKU, category, unit, cost, price, reorder level) | BR-02 | 3 | Done (needs local verification) |
| FR-05 | Product Mgmt | Add/edit/archive categories and suppliers | BR-02 | 3 | Done (needs local verification) |
| FR-06 | Product Mgmt | Barcode API lookup pre-fills name/brand/size; manual fallback | BR-02 | 3 | Done (needs local verification) |
| FR-07 | Product Mgmt | No duplicate barcode or SKU | BR-02 | 3 | Done (needs local verification) |
| FR-08 | Inventory | Stock-in (supplier, date, items, qty, cost) increases stock | BR-03 | 4 | Done (needs local verification) |
| FR-09 | Inventory | Stock adjustment with required reason + note | BR-03 | 4 | Done (needs local verification) |
| FR-10 | Inventory | Auto deduct on completed sale; restore on void/refund | BR-04 | 4 (service) / 6 (wired) | **Partial**: stock service + void/refund restore done (M5); deduction on completed sale in M6 |
| FR-11 | Inventory | Stock list with In/Low/Out label, search + filter | BR-04 | 4 | Done (needs local verification) |
| FR-12 | Inventory | Stock movement history (date, type, qty, user, ref no) | BR-03, BR-04 | 4 | Done (needs local verification) |
| FR-13 | Inventory | SMS to owner at reorder level (1 per product per day) | BR-05 | 4 (service) / 6 (sale trigger) | **Partial**: SMS service, retry, adjustment trigger done; sale trigger in M6 |
| FR-14 | Inventory | Warn if cart qty > stock; block zero-stock items | BR-04 | 4 (helper) / 5 (enforced) | Done (needs local verification): check (M4) + cart enforcement (M5) |
| FR-15 | POS | Add items by barcode scan or name search | BR-06 | 5 | Done (needs local verification) |
| FR-16 | POS | Change qty / remove / clear cart items | BR-06 | 5 | Done (needs local verification) |
| FR-17 | POS | Senior/PWD 20% (ID recorded) or admin discount code | BR-07 | 5 | Done (needs local verification); admin management of codes in M7 (FR-30) |
| FR-18 | POS | Auto subtotal, discount, VAT, total | BR-06 | 5 | Done (needs local verification) |
| FR-19 | POS | Unique transaction number SL-YYYY-000001 | BR-06 | 5 | Done (needs local verification) |
| FR-20 | POS | Hold and resume sale | BR-11 | 5 | Done (needs local verification) |
| FR-21 | POS | Void/refund request with reason; admin approve/reject; restores stock | BR-12 | 5 | Done (needs local verification); end-to-end only after M6 creates paid sales |
| FR-22 | Payments | Cash payment + change | BR-08 | 6 | Not started |
| FR-23 | Payments | E-wallet/card via Payment API; paid only after confirmation | BR-09 | 6 | Not started |
| FR-24 | Receipts | Receipt + REPRINT-marked reprint | BR-10 | 6 | Not started |
| FR-25 | Shifts | Open shift (start cash), close (counted vs expected) | BR-13 | 6 | Not started |
| FR-26 | Reports | Daily sales by payment method, cashier, category | BR-14 | 7 | Not started |
| FR-27 | Reports | Inventory report: stock, low-stock, movements by date range | BR-15 | 7 | Not started |
| FR-28 | Reports | Top/slow products; CSV/PDF export | BR-15 | 7 | Not started |
| FR-29 | Audit | Audit log of key actions, admin view | BR-16 | 7 (viewer) / 2-6 (writes) | Not started |
| FR-30 | Settings | Store name, VAT, default reorder level, discount codes, SMS number | BR-07, BR-17 | 7 | Not started |

## Business requirements (BRD §7) → SRS

| BR | Business requirement | Priority | Linked FR | Status |
|---|---|---|---|---|
| BR-01 | Authorized staff only; owner controls access | Must | FR-01,02,03 | Done (needs local verification) |
| BR-02 | One accurate product list (barcodes, prices, categories, suppliers) | Must | FR-04..07 | Done (needs local verification) |
| BR-03 | Record deliveries and stock corrections | Must | FR-08,09,12 | Done (needs local verification) |
| BR-04 | Stock updates automatically; see available/low/out | Must | FR-10,11,12,14 | Partial (sales wiring in M5/M6) |
| BR-05 | Owner warned before stock-out | Should | FR-13 | **Partial**: SMS service, retry, adjustment trigger done; sale trigger in M6 |
| BR-06 | Quick, correct ring-up; totals and sale numbers automatic | Must | FR-15,16,18,19 | Not started |
| BR-07 | Correct Senior/PWD discounts + store discount codes | Must | FR-17,30 | Partial (FR-17 done; code management FR-30 in M7) |
| BR-08 | Cash payment with correct change | Must | FR-22 | Not started |
| BR-09 | E-wallet / card payment | Should | FR-23 | Not started |
| BR-10 | Printed receipt for every sale | Must | FR-24 | Not started |
| BR-11 | Pause a sale, serve next, resume | Should | FR-20 | Done (needs local verification) |
| BR-12 | Voids/returns only with owner approval | Must | FR-21 | Done (needs local verification); end-to-end only after M6 creates paid sales |
| BR-13 | Owner checks each cashier's cash at shift start/end | Should | FR-25 | Not started |
| BR-14 | Daily sales summary without manual counting | Must | FR-26 | Not started |
| BR-15 | Stock reports; best-selling and slow-moving | Should | FR-27,28 | Not started |
| BR-16 | Owner sees who did important actions | Should | FR-29 | Not started |
| BR-17 | Owner changes settings without a programmer | Could | FR-30 | Not started |
| BR-18 | Online selling, loyalty, branches | Could (future) | Out of scope this version | Out of scope |

## Non-functional requirements (SRS §4)

| NFR | Requirement | Where addressed |
|---|---|---|
| NFR-01 | Pages/API <3 s for 20 users; scan/search <1 s | Indexes on barcode/name; pagination; load check in M8 |
| NFR-02 | Cash sale (<=20 items) saved + stock + receipt <3 s | Single transaction; perf test M8 |
| NFR-03 | Payment wait 30 s -> Pending; SMS 10 s -> queued | **SMS done M4** (10 s timeout, PENDING + retry loop); payment M6 |
| NFR-04 | bcrypt hashes; keys only in server env | **Done M2** (bcryptjs, Zod env) |
| NFR-05 | JWT on all but login/webhook; role check per endpoint; HTTPS | **Global JwtAuthGuard + RolesGuard done M2** (health also public); HTTPS at deploy (M9) |
| NFR-06 | No card/wallet data stored; RA 10173 | Only provider reference stored (M6) |
| NFR-07 | 5-item cash sale <2 min; keyboard+scanner usable; tablet | POS screen built M5 (scan bar auto-focus, Enter adds, F2 focus, large buttons); payment step M6 |
| NFR-08 | External API failure doesn't stop core flow | Adapters + fallbacks (**barcode done M3**; M4, M6) |
| NFR-09 | Sale+payment+stock atomic; stock never negative | **Stock part done M4** (conditional UPDATE + CHECK + tx); sale part M6 |
| NFR-10 | 95% availability; daily DB backup | Backup script/doc (M9) |
| NFR-11 | Extensible payment methods/terminals/discount types | Enums + discount_codes table; adapter interfaces (M1+) |

## Business objectives (BRD §3) — measurement hooks

- OBJ-01 checkout time: `sales.created_at` -> `completed_at`.
- OBJ-03 stock accuracy: inventory report vs shelf count (M7).
- OBJ-04 same-day low-stock alert: `sms_logs`.
- OBJ-05 daily summary <5 min: FR-26.
- OBJ-06 cashless share >=15%: FR-26 payment-method breakdown.

