# Security — RLS and grants

PRD §6. The rule: anyone can read the menu; nobody can write except through `place_order`.

## Matrix

| Table | anon / authenticated select | insert / update / delete |
|---|---|---|
| `dishes` | ✅ | ❌ |
| `ingredients` | ✅ | ❌ |
| `dish_ingredients` | ✅ | ❌ |
| `price_policy` | ✅ | ❌ (SQL Editor only) |
| `price_history` | ✅ | ❌ |
| `orders` | ❌ | ❌ |

| Function | anon / authenticated execute |
|---|---|
| `place_order(text)` | ✅ |
| `reprice_all()`, `broadcast_menu()`, `drain_reprice()`, `on_policy_change()`, `today()` | ❌ |
| `forecast_day()` (Phase 4) | see [decisions.md](../decisions.md) D9 |

Every function: `security definer set search_path = ''`, all identifiers schema-qualified.

## SQL (end of `0000_init.sql`, re-run the revoke block in every later migration)
```sql
alter table public.ingredients      enable row level security;
alter table public.dishes           enable row level security;
alter table public.dish_ingredients enable row level security;
alter table public.orders           enable row level security;
alter table public.price_policy     enable row level security;
alter table public.price_history    enable row level security;

create policy "read" on public.dishes           for select to anon, authenticated using (true);
create policy "read" on public.ingredients      for select to anon, authenticated using (true);
create policy "read" on public.dish_ingredients for select to anon, authenticated using (true);
create policy "read" on public.price_policy     for select to anon, authenticated using (true);
create policy "read" on public.price_history    for select to anon, authenticated using (true);
-- orders: no policy at all → invisible to clients

-- Belt and braces: drop write privileges even though RLS already blocks them
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;

-- Supabase grants EXECUTE on new functions to anon/authenticated by default. Undo it.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant execute on function public.place_order(text) to anon, authenticated;  -- from Phase 1 on
```
Phase 0 has no `place_order` yet: leave the `grant` line out of `0000_init.sql` and add it in `0001_ordering.sql`.

## Verify
```sql
-- 1. RLS on everywhere → expect 6 rows, all true
select tablename, rowsecurity from pg_tables where schemaname = 'public';

-- 2. Only place_order is callable → expect exactly one row: place_order
select p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute');

-- 3. Every function pins search_path → expect 0 rows
select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and (proconfig is null or not 'search_path=""' = any(proconfig));
```
From outside (anon key):
```bash
curl -s -X POST "$URL/rest/v1/rpc/reprice_all" -H "apikey: $KEY" -H "Authorization: Bearer $KEY"   # → permission denied
curl -s "$URL/rest/v1/orders" -H "apikey: $KEY" -H "Authorization: Bearer $KEY"                      # → []
```
Also run Dashboard → Advisors → Security. Expect zero errors.

## Never
- Service role key in the repo, in `.env` committed, or in Vercel.
- A policy with `for all` or `for update`.
