# Phase 0 — Deployed skeleton

**Budget:** 15 min (minute 0 → 15) · **PRD:** §5, §6, §7 Phase 0

**Done when:** the live Vercel URL shows the menu ranked by `sales_today`, base price struck through, adjusted price from the database.

## Tasks

### Repo + infra (≈3 min) — see [runbook/setup.md](../runbook/setup.md)
- [ ] Public GitHub repo created, `main` pushed
- [ ] Supabase project created; URL + anon key copied
- [ ] Vercel project linked to the repo, env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` set

### Database — `supabase/migrations/0000_init.sql` (≈7 min)
- [ ] Schema exactly as PRD §5 (6 tables + 2 indexes)
- [ ] `public.today()` — local Argentina date, used instead of `current_date` ([decisions.md](../decisions.md) D1):
  ```sql
  create function public.today() returns date language sql stable set search_path = ''
  as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;
  ```
- [ ] Seed from [spec/seed.md](../spec/seed.md): 10 ingredients, 10 dishes, recipes, 1 `price_policy` row. Seed `price` = `base_price`.
- [ ] RLS + grants from [spec/security.md](../spec/security.md)
- [ ] `public.reprice_all()` per [spec/pricing-rule.md](../spec/pricing-rule.md):
  - `language plpgsql security definer set search_path = ''`
  - updates `price, adj, raw, popularity, band_low, band_high, reasons, updated_at`
  - inserts into `price_history` only for dishes whose `price` changed
  - returns the number of dishes whose price changed (`int`) — Phase 1 uses it to decide whether to broadcast
- [ ] `revoke execute on function public.reprice_all() from public, anon, authenticated;`
- [ ] Last line of the migration: `select public.reprice_all();`

### Frontend (≈4 min)
- [ ] `npm create vite@latest . -- --template react-ts`, add `@supabase/supabase-js`
- [ ] `src/lib/supabase.ts` — client from the two env vars
- [ ] `src/App.tsx` — `select * from dishes order by sales_today desc`; each row: rank, name, ~~base_price~~, `price`, `adj` as `+4.0%` / `-36.5%`
- [ ] Price formatting: `Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })`
- [ ] `vercel.json` with SPA rewrite so `/screen` works later:
  ```json
  { "rewrites": [{ "source": "/(.*)", "destination": "/" }] }
  ```

### Ship (≈1 min)
- [ ] Push, wait for Vercel deploy, open the live URL on a phone

## Verify
```sql
-- Compare with the expected table in spec/pricing-rule.md (on the day the seed is applied)
select name, sales_today, popularity, band_low, band_high, raw, adj, price
from dishes order by sales_today desc;

select count(*) from price_history;  -- > 0 (seed prices changed on first reprice)
select public.reprice_all();          -- run twice: second call returns 0, no new history rows
```

## Cut first if over budget
1. Currency formatting → plain `$ 14.500`
2. Reasons text polish → keep reasons minimal (Phase 2 shows them)
3. Never cut: RLS, `reprice_all()` exactness, the deploy.

## Then
Tick Phase 0 in [STATUS.md](../STATUS.md). Next: [Phase 1](phase-1-ordering-realtime.md).
