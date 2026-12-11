# Development Log

Newest first. One entry per session/milestone.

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
