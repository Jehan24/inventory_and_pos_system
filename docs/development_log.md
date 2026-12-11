# Development Log

Newest first. One entry per session/milestone.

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
