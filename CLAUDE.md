# Menú Vivo — agent rules

Source of truth: `docs/PRD.md`. Current state: `docs/STATUS.md`. Read both before doing anything.

## Non-negotiables
- All business logic lives in Postgres. The frontend only reads tables, subscribes to the `menu` broadcast, and calls `rpc('place_order')`. No API routes, no Edge Functions (unless Phase 4 needs one).
- Implement the pricing rule in `docs/PRD.md` §4 exactly. Check output against the expected table in `docs/spec/pricing-rule.md`.
- Ship order: finish a phase (deployed on Vercel + pushed) before starting the next. The last finished phase is the product.
- Frontend env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` only. Never put the service role key in the repo or in Vercel.
- Every table has RLS. Writes only through `security definer` functions with `set search_path = ''`. Only `place_order` is executable by `anon`/`authenticated`.
- Plain CSS. No UI libraries.

## Layout
- `supabase/migrations/` — one migration per phase, timestamp-named (`20261210000000_init.sql`, ...), applied with `npx supabase db push --remote`. Never edit a migration that is already applied; add a new one.
- `src/` — Vite + React + TS app. Routes: `/` (phone), `/screen` (projector).
- `scripts/pricing_oracle.py` — reference implementation of §4 against the seed. Use it to check `reprice_all()`.

## After each phase
1. Run the phase's "Verify" section.
2. Push to `main`, confirm the Vercel deploy is live.
3. Tick the phase in `docs/STATUS.md` with the time.
