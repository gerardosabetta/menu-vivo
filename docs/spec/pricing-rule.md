# Pricing rule — build plan for `reprice_all()`

Formulas: [PRD §4](../PRD.md#4-pricing-rule-the-core-implement-exactly). This file says how to write them as one SQL statement and what the output must be.

## Signature
```sql
create or replace function public.reprice_all() returns int  -- number of dishes whose price changed
language plpgsql security definer set search_path = '' as $$ ... $$;
revoke execute on function public.reprice_all() from public, anon, authenticated;
```

`clamp(x, a, b)` = `greatest(a, least(b, x))`. Inline it or add `public.clamp(numeric, numeric, numeric)` as `immutable`.

## CTE plan
All table names schema-qualified (`public.`) because `search_path = ''`.

| CTE | Grain | Columns |
|---|---|---|
| `pol` | 1 row | `down_cold, down_star, up_cold, up_star` from `price_policy` |
| `pop` | dish | `id, base_price, sales_today, p = percent_rank() over (order by sales_today)`, `puesto = rank() over (order by sales_today desc)` |
| `usage` | ingredient | `daily_use = sum(greatest(d.sales_today,1) * di.qty)` from `dish_ingredients di join dishes d` |
| `ing` | ingredient | `days = expires_on - public.today()`, `cover = coalesce(stock / nullif(daily_use,0), 99)`, then `e`, `w`, `down_i`, `sc` |
| `per_dish` | dish | `down = max(down_i)`, `up_sc = max(0.8 * sc)` over the recipe; `ing_reasons = jsonb_agg(...)` |
| `calc` | dish | `max_down, max_up, hot, up, s, adj, raw, price, band_low = -max_down, band_high = max_up, reasons` |

Then:
1. `update public.dishes d set price, adj, raw, popularity, band_low, band_high, reasons, updated_at = now() from calc where d.id = calc.id and (d.price, d.adj, d.reasons, …) is distinct from (…)` — skip no-op updates
2. `insert into public.price_history (dish_id, price, adj)` for rows where the **price** changed. Easiest: capture old prices in a CTE before the update, or use `update … returning` plus a join on the old price.
3. `get diagnostics` / count → return it. Phase 1 adds: `if changed > 0 then perform public.broadcast_menu(); end if;`

## Storage conventions
- `adj`, `raw`, `band_low`, `band_high` are **percent** (e.g. `-36.5`), not fractions.
- `band_low = -max_down(p)` (negative), `band_high = +max_up(p)` (positive).
- `popularity = p` in [0, 1].
- Store `adj`/`raw` rounded to 1 decimal (`round(x, 1)`) — the UI shows one decimal anyway. Compute `price` from the **unrounded** `adj`.
- `price = round(base_price * (1 + adj/100) / 50) * 50` — Postgres `round(numeric)` rounds half away from zero. Cast to `numeric` before rounding, not `float8`.

## Reasons
Rules in [decisions.md](../decisions.md) D3. Output example for the tarta:
```json
[{"kind":"down","text":"Sobra verdura de hoja: alcanza 4.3 días, vence en 1"},
 {"kind":"down","text":"Verdura de hoja vence mañana"}]
```

## Expected output on the seed
From `python3 scripts/pricing_oracle.py` on the day the seed is applied (expiries relative to today). `reprice_all()` must match to 0.1 % on `adj` and exactly on `price`.

| Dish | sales | base | p | band | s | raw % | adj % | price |
|---|---|---|---|---|---|---|---|---|
| Milanesa napolitana | 34 | 14500 | 1.00 | −5.0 … +20.0 | +0.47 | +9.4 | +9.4 | 15850 |
| Empanadas de carne ×3 | 28 | 6900 | 0.89 | −8.9 … +18.1 | +0.19 | +3.8 | +3.4 | 7150 |
| Choripán | 22 | 6200 | 0.78 | −12.8 … +16.2 | +0.25 | +5.0 | +4.0 | 6450 |
| Bife de chorizo | 19 | 21900 | 0.67 | −16.7 … +14.3 | +0.08 | +1.6 | +1.2 | 22150 |
| Lomito completo | 14 | 16800 | 0.56 | −20.6 … +12.4 | +0.12 | +2.4 | +1.5 | 17050 |
| Provoleta | 12 | 8900 | 0.44 | −24.4 … +10.6 | +0.36 | +7.1 | +3.8 | 9250 |
| Ravioles de ricota | 9 | 11800 | 0.33 | −28.3 … +8.7 | −0.50 | −20.0 | −14.2 | 10150 |
| Flan casero | 7 | 5200 | 0.22 | −32.2 … +6.8 | 0.00 | 0.0 | 0.0 | 5200 |
| Ensalada César | 6 | 10200 | 0.11 | −36.1 … +4.9 | −0.54 | −21.7 | −19.6 | 8200 |
| Tarta de verduras | 4 | 9400 | 0.00 | −40.0 … +3.0 | −0.91 | −36.5 | −36.5 | 5950 |

Per-ingredient intermediates (for debugging):

| ingredient | daily_use | cover | days | e | w | down_i | sc |
|---|---|---|---|---|---|---|---|
| pollo | 9.40 | 0.85 | 1 | 0.75 | 0.00 | 0.38 | 0.43 |
| carne_picada | 5.60 | 1.61 | 3 | 0.25 | 0.00 | 0.12 | 0.00 |
| bife | 10.40 | 1.35 | 4 | 0.00 | 0.00 | 0.00 | 0.10 |
| ricota | 1.35 | 3.11 | 2 | 0.50 | 0.36 | 0.50 | 0.00 |
| muzzarella | 3.42 | 1.75 | 6 | 0.00 | 0.00 | 0.00 | 0.00 |
| provolone | 2.40 | 0.83 | 10 | 0.00 | 0.00 | 0.00 | 0.44 |
| chorizo | 22.00 | 1.82 | 5 | 0.00 | 0.00 | 0.00 | 0.00 |
| verdura | 2.10 | 4.29 | 1 | 0.75 | 0.77 | 0.91 | 0.00 |
| huevos | 114.00 | 3.16 | 12 | 0.00 | 0.00 | 0.00 | 0.00 |
| pan | 42.00 | 0.81 | 2 | 0.50 | 0.00 | 0.25 | 0.46 |

## Quick check query
```sql
select id, sales_today, round(popularity,2) p, band_low, band_high, raw, adj, price,
       jsonb_array_length(reasons) n_reasons
from public.dishes order by sales_today desc;
```
