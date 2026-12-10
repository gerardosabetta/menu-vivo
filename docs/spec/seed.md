# Seed data

Chosen so the demo story works on the first load (checked with `scripts/pricing_oracle.py`):

- **Tarta de verduras** is the Oferta del día at **−36.5 %** (verdura expires tomorrow, lots left, lowest sales).
- **Milanesa** is the top seller and goes **up +9.4 %** (pollo is scarce, dish is hot).
- **Ravioles** get a mid discount from ricota ("Sobra ricota: alcanza 3.1 días, vence en 2").
- **Choripán** goes up a little from scarce pan ("Queda poco pan: 0.8 días").

Expiries are **relative to the local date** (`public.today()`, see [decisions.md](../decisions.md) D1), so the seed works on any day.

## Ingredients

| id | name | unit | stock | expires | Story |
|---|---|---|---|---|---|
| `pollo` | Pollo | kg | 8 | today + 1 | Scarce (0.85 days) **and** expiring |
| `carne_picada` | Carne picada | kg | 9 | today + 3 | Mild expiry pressure |
| `bife` | Bife | kg | 14 | today + 4 | Slightly scarce |
| `ricota` | Ricota | kg | 4.2 | today + 2 | Will be wasted → ravioles discount |
| `muzzarella` | Muzzarella | kg | 6 | today + 6 | Neutral |
| `provolone` | Provolone | kg | 2 | today + 10 | Scarce → provoleta up |
| `chorizo` | Chorizo | u | 40 | today + 5 | Neutral |
| `verdura` | Verdura de hoja | kg | 9 | today + 1 | **The demo**: expiring + oversupplied |
| `huevos` | Huevos | u | 360 | today + 12 | Neutral, used everywhere |
| `pan` | Pan | u | 34 | today + 2 | Scarce (0.8 days) |

## Dishes and recipes

| id | name | base_price | sales_today | recipe (qty per dish) |
|---|---|---|---|---|
| `milanesa` | Milanesa napolitana | 14500 | 34 | pollo 0.25, muzzarella 0.08, huevos 1 |
| `empanadas` | Empanadas de carne ×3 | 6900 | 28 | carne_picada 0.2, huevos 1 |
| `choripan` | Choripán | 6200 | 22 | chorizo 1, pan 1 |
| `bife_chorizo` | Bife de chorizo | 21900 | 19 | bife 0.4 |
| `lomito` | Lomito completo | 16800 | 14 | bife 0.2, pan 1, huevos 1, muzzarella 0.05 |
| `provoleta` | Provoleta | 8900 | 12 | provolone 0.2 |
| `ravioles` | Ravioles de ricota | 11800 | 9 | ricota 0.15, huevos 1 |
| `flan` | Flan casero | 5200 | 7 | huevos 3 |
| `cesar` | Ensalada César | 10200 | 6 | verdura 0.15, pollo 0.15, pan 1 |
| `tarta` | Tarta de verduras | 9400 | 4 | verdura 0.3, huevos 2 |

## SQL

Idempotent (upserts), so the same file resets the demo. Put it at the end of `0000_init.sql` **and** save a copy as `supabase/seed_reset.sql` for the [demo reset](../demo-script.md#reset-before-the-demo).

```sql
insert into public.price_policy (id) values (1)
on conflict (id) do update set down_cold = 40, down_star = 5, up_cold = 3, up_star = 20;

insert into public.ingredients (id, name, unit, stock, expires_on) values
  ('pollo',        'Pollo',           'kg',   8,   public.today() + 1),
  ('carne_picada', 'Carne picada',    'kg',   9,   public.today() + 3),
  ('bife',         'Bife',            'kg',  14,   public.today() + 4),
  ('ricota',       'Ricota',          'kg',   4.2, public.today() + 2),
  ('muzzarella',   'Muzzarella',      'kg',   6,   public.today() + 6),
  ('provolone',    'Provolone',       'kg',   2,   public.today() + 10),
  ('chorizo',      'Chorizo',         'u',   40,   public.today() + 5),
  ('verdura',      'Verdura de hoja', 'kg',   9,   public.today() + 1),
  ('huevos',       'Huevos',          'u',  360,   public.today() + 12),
  ('pan',          'Pan',             'u',   34,   public.today() + 2)
on conflict (id) do update set stock = excluded.stock, expires_on = excluded.expires_on;

insert into public.dishes (id, name, base_price, sales_today, price) values
  ('milanesa',     'Milanesa napolitana',   14500, 34, 14500),
  ('empanadas',    'Empanadas de carne ×3',  6900, 28,  6900),
  ('choripan',     'Choripán',               6200, 22,  6200),
  ('bife_chorizo', 'Bife de chorizo',       21900, 19, 21900),
  ('lomito',       'Lomito completo',       16800, 14, 16800),
  ('provoleta',    'Provoleta',              8900, 12,  8900),
  ('ravioles',     'Ravioles de ricota',    11800,  9, 11800),
  ('flan',         'Flan casero',            5200,  7,  5200),
  ('cesar',        'Ensalada César',        10200,  6, 10200),
  ('tarta',        'Tarta de verduras',      9400,  4,  9400)
on conflict (id) do update set sales_today = excluded.sales_today;

insert into public.dish_ingredients (dish_id, ingredient_id, qty) values
  ('milanesa','pollo',0.25), ('milanesa','muzzarella',0.08), ('milanesa','huevos',1),
  ('empanadas','carne_picada',0.2), ('empanadas','huevos',1),
  ('choripan','chorizo',1), ('choripan','pan',1),
  ('bife_chorizo','bife',0.4),
  ('lomito','bife',0.2), ('lomito','pan',1), ('lomito','huevos',1), ('lomito','muzzarella',0.05),
  ('provoleta','provolone',0.2),
  ('ravioles','ricota',0.15), ('ravioles','huevos',1),
  ('flan','huevos',3),
  ('cesar','verdura',0.15), ('cesar','pollo',0.15), ('cesar','pan',1),
  ('tarta','verdura',0.3), ('tarta','huevos',2)
on conflict (dish_id, ingredient_id) do update set qty = excluded.qty;

select public.reprice_all();
```

If you change any number here, update `scripts/pricing_oracle.py` and the expected table in [pricing-rule.md](pricing-rule.md).
