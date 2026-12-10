# Architecture

## 1. Stack (and deviation from SRS §5.2)
| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), TypeScript, TailwindCSS 3.4, ShadCN UI, TanStack Query v5 |
| Backend | NestJS 11, TypeScript, Swagger (`/api/docs`) |
| Validation | Zod (backend request schemas, env validation; shared rules mirrored in frontend forms) |
| Database / ORM | MySQL 8, Prisma ORM |
| Auth | JWT (access token) + bcrypt |
| Testing | Jest (unit + e2e), Supertest |
| VCS | Git, milestone-based Conventional Commits |

**Deviation:** SRS §5.2 lists Node/Express + Bootstrap. The project owner mandated NestJS + Next.js. SRS §5.2 allows a different stack if stated clearly; SRS §5.2 should be updated to match (tracked in system_overview.md → Known Issues).

## 2. High-level design
```
Browser (Next.js)  --HTTPS/JSON-->  NestJS REST API (/api/v1)  --Prisma-->  MySQL 8
                                        |
                                        +--> Payment gateway adapter (PayMongo, simulated)
                                        +--> SMS adapter (Semaphore, simulated)
                                        +--> Barcode adapter (Open Food Facts, real public API)
```
The frontend never calls external APIs (SRS 2.1). All secrets live in server env vars (NFR-04).

## 3. Backend layering (Clean / Modular)
Each feature is a Nest module with the same shape:
```
src/modules/<feature>/
  <feature>.module.ts
  <feature>.controller.ts     HTTP only: routing, Swagger, guards, Zod pipe. No business logic.
  <feature>.service.ts        Business rules + orchestration. No HTTP types.
  <feature>.repository.ts     (optional) Prisma queries when they get complex.
  <feature>.schemas.ts        Zod schemas + inferred DTO types.
  dto/                        Swagger-only response classes where needed
  <feature>.service.spec.ts
```
Cross-cutting (`src/common`): `AllExceptionsFilter` (SRS error format), `ZodValidationPipe`, `JwtAuthGuard` (global), `RolesGuard` + `@Roles()`, `@Public()`, `@CurrentUser()`, audit interceptor/service.

### Planned modules
`auth`, `users`, `products`, `categories`, `suppliers`, `barcode`, `inventory` (stock-in, adjustments, movements, levels), `sales` (cart, hold, discounts), `payments` (+ webhook), `receipts`, `void-requests`, `shifts`, `reports`, `audit`, `settings`, `sms`, `health`, `prisma` (global).

### Dependency direction
controller -> service -> (repository | PrismaService | other module's exported service). Services never import controllers. Integrations sit behind interfaces (`PaymentGateway`, `SmsGateway`, `BarcodeGateway`) with DI tokens so simulated and real implementations are swappable by env (`PAYMENT_MODE`, `SMS_MODE`) — satisfies NFR-11 and the "simulation" requirement.

## 4. Key cross-cutting designs
- **Transactions (NFR-09):** `prisma.$transaction(async tx => ...)` for: complete sale (sale + payment + stock deduction + movements), stock-in, adjustment, approved void/refund. Stock decrement uses a conditional update (`UPDATE products SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?`) and fails with 409 if 0 rows affected; plus a DB `CHECK (stock_qty >= 0)`.
- **Transaction numbers (FR-19):** `sequences` table row per `SALE-<year>`, incremented inside the transaction (`SL-2026-000001`).
- **AuthN/AuthZ (NFR-05):** global JWT guard; `@Public()` only on login, payment webhook (HMAC signature verified) and health. Every other handler declares `@Roles(...)`; default for undeclared roles = deny.
- **Auto logout (FR-02):** access token TTL 15 min; frontend refreshes it on user activity (sliding) and logs out after 15 min idle.
- **Errors:** one JSON shape `{ "error": { "code", "message", "details?" } }` with 400/401/403/404/409/500.
- **Audit (FR-29):** `AuditService.log()` called from services for login, price change, stock adjustment, void, refund, account change, settings change, receipt reprint.
- **External API resilience (NFR-03, NFR-08):** payment wait 30 s then `PENDING`; SMS timeout 10 s then `sms_logs.status = PENDING` and a scheduled retry (`@nestjs/schedule`); barcode failure => manual entry.
- **Money:** `Decimal(12,2)` in DB; computed with `Prisma.Decimal`, never JS floats.

## 5. Frontend structure (Next.js)
```
apps/web/src/
  app/                (App Router) route groups: (auth)/login, (cashier)/pos, (inventory)/..., (admin)/...
  components/ui/      ShadCN primitives
  components/         shared feature components (DataTable, StatusBadge, ConfirmDialog)
  lib/                api client (fetch wrapper + JWT), utils, zod form schemas, query keys
  hooks/              TanStack Query hooks per feature (useProducts, useSales...)
```
Minimal UI: cards, tables, forms, modal dialogs. No animations. Role-based menu from JWT claims. POS screen usable with keyboard + scanner only (NFR-07).

## 6. Repository layout
See `system_overview.md` §5.
