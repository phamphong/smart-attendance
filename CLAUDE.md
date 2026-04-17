# Smart Attendance

## Tech Stack
- Monorepo: Turborepo + pnpm workspaces
- API: NestJS + Fastify adapter (apps/api)
- Mobile: React Native / Expo (apps/mobile)
- Admin: ReactJS + rsbuild + shadcn/ui (apps/admin)
- Auth: better-auth
- DB: PostgreSQL + Drizzle ORM (packages/db)
- Cache/Queue: Redis 7.2 + BullMQ
- Shared: Zod schemas + types (packages/shared)

## Commands
- `pnpm dev` — start all apps in dev mode
- `pnpm build` — build all apps
- `pnpm test` — run all tests
- `pnpm db:generate` — generate Drizzle migrations
- `pnpm db:migrate` — run migrations
- `pnpm db:seed` — seed database
- `docker-compose up` — start PostgreSQL + Redis + API

## Conventions
- Conventional Commits: feat/fix/docs/chore/refactor
- API response format: `{ data, meta, error }`
- Validation: Zod schemas in packages/shared
- Testing: Vitest, TDD approach
- Git Flow: main ← develop ← feature/* | release/* | hotfix/*
