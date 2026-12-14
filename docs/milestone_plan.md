# Milestone Plan

Each milestone ends with: tests passing, `feature_tracking.md` + `system_overview.md` + `development_log.md` updated, one Conventional Commit (small preparatory commits allowed).

| # | Scope | FR | Commit message | Status |
|---|---|---|---|---|
| 1 | Project setup: git, Prisma schema + client, NestJS, Next.js, docs | — | `feat: initialize project structure` | Done |
| 2 | Auth: login, JWT, bcrypt, roles guard, 15-min session, staff accounts, seed admin | FR-01..03 | `feat(auth): implement JWT authentication and role management` | **Done (needs local verification)** |
| 3 | Products, categories, suppliers, barcode lookup, uniqueness, CHECK migration | FR-04..07 | `feat(products): implement product catalog management` | **Done (needs local verification)** |
| 4 | Stock-in, adjustments, deduct/restore service, levels, movements, SMS low-stock | FR-08..14 | `feat(inventory): implement stock management module` | **Done (needs local verification)** |
| 5 | Cart, scan/search, qty edits, discounts, totals, SL numbers, hold/resume, void/refund requests | FR-15..21 | `feat(pos): implement complete sales workflow` | **Done (needs local verification)** |
| 6 | Cash + e-wallet/card payments, webhook, receipts/reprint, shifts | FR-22..25 | `feat(payments): implement checkout and receipt system` | **Next** |
| 7 | Reports, CSV/PDF export, audit log views, settings, discount codes admin | FR-26..30 | `feat(admin): implement reports audit logs and settings` | Pending |
| 8 | Unit + integration (e2e) tests, NFR checks | all | `test: add integration and unit tests` | Pending |
| 9 | Final docs, Swagger polish, traceability, deployment/backup notes | all | `docs: finalize project documentation` | Pending |

## Cross-milestone dependencies (read before starting M4–M6)
- **FR-10** (deduct/restore on sale/void) is listed in M4. M4 builds `StockService.deduct/restore` (transactional, tested directly); it is *wired* into sales in M6 (completion) and M5/M6 (void/refund approval). FR-10 is "Done" only after M6.
- **FR-13** SMS: M4 builds SMS service + trigger on adjustments; the sale trigger is added in M6.
- **FR-14** stock-check helper in M4; enforced in cart endpoints in M5.
- **FR-17** discount codes: M5 reads codes (seeded); admin CRUD arrives with FR-30 in M7.
- **FR-21** approval workflow is built in M5; restoring stock for a COMPLETED sale can only be e2e-tested after M6.
- `sales.shift_id` is nullable until M6, when "sale requires an open shift" is enforced.

## Milestone definition of done
1. Code compiles (`npm run build`), lint clean, tests green.
2. Swagger shows new endpoints with roles.
3. Audit entries written for the FR-29 actions introduced.
4. Docs updated (see top).
