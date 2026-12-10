<img src="assets/icon.svg" width="64" height="64" alt="">

# Menú Vivo

A restaurant menu whose prices adjust themselves from stock, expiry dates and popularity. All business logic lives in Postgres (Supabase). The frontend only reads data and calls one RPC.

Built at Supabase Builder Day, Rosario.

- Live: https://menu-vivo-kappa.vercel.app
- Phone menu: `/` · Projector screen: `/screen`

## Docs

| Start here | |
|---|---|
| [docs/STATUS.md](docs/STATUS.md) | Where we are right now. Update after every phase. |
| [docs/PRD.md](docs/PRD.md) | The source of truth. |

| Phases (ship in order) | Target |
|---|---|
| [Phase 0 — Deployed skeleton](docs/phases/phase-0-skeleton.md) | 15 min |
| [Phase 1 — Ordering + live updates](docs/phases/phase-1-ordering-realtime.md) | 25 min |
| [Phase 2 — Make the rule visible](docs/phases/phase-2-visible-rule.md) | 20 min |
| [Phase 3 — Cron + queue debounce](docs/phases/phase-3-cron-queue.md) | 15 min |
| [Phase 4 — Forecast + history (stretch)](docs/phases/phase-4-forecast.md) | stretch |

| Specs | |
|---|---|
| [Pricing rule](docs/spec/pricing-rule.md) | §4 as a SQL build plan + expected output table |
| [Seed data](docs/spec/seed.md) | Recipes, stock, expiries, chosen so the demo works |
| [Realtime contract](docs/spec/realtime-contract.md) | Topic, event, payload shape shared by DB and UI |
| [Security](docs/spec/security.md) | RLS + grants checklist and verification queries |
| [Decisions](docs/decisions.md) | Gaps in the PRD and how we resolved them |

| Runbooks | |
|---|---|
| [Setup](docs/runbook/setup.md) | Supabase project, Vercel, env vars, repo |
| [Submission](docs/runbook/submission.md) | Pre-minute-90 checklist |
| [Demo script](docs/demo-script.md) | The 90-second demo, with fallback lines |

## Simulate traffic

```bash
# needs .env.local (VITE_ vars) and .env.sim.local (SUPABASE_SECRET_KEY, never committed)
node --env-file=.env.local --env-file=.env.sim.local scripts/simulate.mjs 5 2000   # 5 orders/s, restock 2 s after sin stock
```

## Stack

Supabase (Postgres, RPC, Realtime Broadcast, pg_cron, pgmq) · Vite + React + TypeScript · Vercel.
