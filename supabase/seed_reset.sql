-- Demo reset: idempotent seed. Run in SQL Editor after: delete from public.orders; delete from public.price_history;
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
