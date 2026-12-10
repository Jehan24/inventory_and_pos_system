# Inventory and POS System

Group 6 · BSIT 1-3 Ladderized · System Integration and Architecture 1
Implements SRS v1.0 (FR-01..30, NFR-01..11) and BRD v1.0 (BR-01..18).

**Stack:** Next.js 15 · NestJS 11 · MySQL 8 · Prisma · Zod · JWT/bcrypt · TanStack Query · Tailwind + ShadCN · Jest

## Quick start
```bash
# 1. Database
docker compose up -d

# 2. Install (repo root)
npm install

# 3. Backend env + DB
cp apps/api/.env.example apps/api/.env      # set JWT_SECRET (32+ chars)
npm run db:generate
npm run db:migrate -- --name init

# 4. Frontend env
cp apps/web/.env.example apps/web/.env.local

# 5. Run
npm run dev:api     # http://localhost:4000/api/v1  · Swagger: /api/docs
npm run dev:web     # http://localhost:3000
npm test
```

## Docs (start with `docs/system_overview.md`)
`system_overview.md` · `architecture.md` · `database_design.md` · `api_design.md` · `roles_and_permissions.md` · `feature_tracking.md` · `milestone_plan.md` · `development_log.md`

## Commit convention
Conventional Commits, one commit per milestone (see `docs/milestone_plan.md`).
