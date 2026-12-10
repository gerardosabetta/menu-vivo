-- Phase 0: schema, seed, RLS, reprice_all(). See docs/PRD.md §4–§6, docs/spec/*.

-- Local restaurant date (docs/decisions.md D1)
create function public.today() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- Schema (PRD §5)
create table public.ingredients (
  id text primary key, name text not null, unit text not null check (unit in ('kg','u')),
  stock numeric not null check (stock >= 0), expires_on date not null);
create table public.dishes (
  id text primary key, name text not null, base_price int not null,
  sales_today int not null default 0, price int not null, adj numeric not null default 0,
  raw numeric not null default 0, popularity numeric not null default 0,
  band_low numeric not null default 0, band_high numeric not null default 0,
  reasons jsonb not null default '[]', updated_at timestamptz default now());
create table public.dish_ingredients (
  dish_id text references public.dishes on delete cascade, ingredient_id text references public.ingredients,
  qty numeric not null, primary key (dish_id, ingredient_id));
create table public.orders (  -- append-only event log
  id bigint generated always as identity primary key, dish_id text references public.dishes,
  created_at timestamptz default now());
create table public.price_policy (
  id int primary key default 1 check (id = 1),
  down_cold numeric default 40, down_star numeric default 5,
  up_cold numeric default 3, up_star numeric default 20);
create table public.price_history (
  id bigint generated always as identity primary key, dish_id text references public.dishes,
  price int not null, adj numeric not null, at timestamptz default now());
create index on public.orders (dish_id, created_at);
create index on public.price_history (dish_id, at);

-- Pricing rule (PRD §4, docs/spec/pricing-rule.md). Returns number of dishes whose price changed.
create function public.reprice_all() returns int
language plpgsql security definer set search_path = ''
as $$
declare
  changed int;
begin
  with
  pol as (
    select down_cold, down_star, up_cold, up_star from public.price_policy where id = 1
  ),
  pop as (
    select d.id, d.base_price,
           (percent_rank() over (order by d.sales_today))::numeric as p,
           rank() over (order by d.sales_today desc) as puesto
    from public.dishes d
  ),
  usage as (
    select di.ingredient_id as id, sum(greatest(d.sales_today, 1) * di.qty) as daily_use
    from public.dish_ingredients di join public.dishes d on d.id = di.dish_id
    group by di.ingredient_id
  ),
  ing0 as (
    select i.id, i.name,
           (i.expires_on - public.today()) as days,
           coalesce(i.stock / nullif(u.daily_use, 0), 99) as cover
    from public.ingredients i left join usage u on u.id = i.id
  ),
  ing1 as (
    select ing0.*,
           greatest(0, least(1, (4 - days) / 4.0)) as e,
           case when cover > 0 and cover > days and days <= 7
                then greatest(0, least(1, (cover - days) / cover)) else 0 end as w,
           greatest(0, least(1, (1.5 - cover) / 1.5)) as sc
    from ing0
  ),
  ing as (
    select ing1.*, greatest(0, least(1, 0.5 * e + 0.7 * w)) as down_i from ing1
  ),
  per_dish as (
    select di.dish_id as id, max(i.down_i) as down, max(0.8 * i.sc) as up_sc
    from public.dish_ingredients di join ing i on i.id = di.ingredient_id
    group by di.dish_id
  ),
  ing_reasons as (
    select di.dish_id, r.kind, r.txt, r.mag
    from public.dish_ingredients di
    join ing i on i.id = di.ingredient_id
    cross join lateral (values
      ('down', case when i.e > 0 then i.name || case when i.days <= 0 then ' vence hoy'
                                                   when i.days = 1 then ' vence mañana'
                                                   else ' vence en ' || i.days || ' días' end end, i.e),
      ('down', case when i.w > 0 then 'Sobra ' || lower(i.name) || ': alcanza '
                                      || to_char(i.cover, 'FM990.0') || ' días, vence en ' || i.days end, i.w),
      ('up',   case when i.sc > 0 then 'Queda poco ' || lower(i.name) || ': '
                                      || to_char(i.cover, 'FM990.0') || ' días' end, i.sc)
    ) as r(kind, txt, mag)
    where r.txt is not null
  ),
  calc as (
    select p.id, p.base_price, p.p, p.puesto, pol.down_cold, pol.up_star,
           pol.down_cold + (pol.down_star - pol.down_cold) * p.p as max_down,
           pol.up_cold + (pol.up_star - pol.up_cold) * p.p as max_up,
           coalesce(pd.down, 0) as down,
           coalesce(pd.up_sc, 0) as up_sc,
           0.5 * greatest(0, least(1, (p.p - 0.7) / 0.3)) as hot
    from pop p cross join pol left join per_dish pd on pd.id = p.id
  ),
  calc2 as (
    select calc.*, greatest(-1, least(1, greatest(0, least(1, up_sc + hot)) - down)) as s from calc
  ),
  final as (
    select c.id, c.p, c.max_down, c.max_up,
           case when c.s < 0 then c.s * c.max_down else c.s * c.max_up end as adj,
           case when c.s < 0 then c.s * c.down_cold else c.s * c.up_star end as raw,
           (round(c.base_price * (1 + (case when c.s < 0 then c.s * c.max_down else c.s * c.max_up end) / 100) / 50) * 50)::int as price,
           coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'text', r.txt) order by r.mag desc)
                     from ing_reasons r where r.dish_id = c.id), '[]'::jsonb)
           || case when c.hot > 0
                   then jsonb_build_array(jsonb_build_object('kind', 'up', 'text', 'Top ' || c.puesto || ' en ventas'))
                   else '[]'::jsonb end as reasons
    from calc2 c
  ),
  old as (
    select id, price from public.dishes
  ),
  upd as (
    update public.dishes d
    set price = f.price, adj = round(f.adj, 1), raw = round(f.raw, 1), popularity = round(f.p, 4),
        band_low = round(-f.max_down, 1), band_high = round(f.max_up, 1), reasons = f.reasons,
        updated_at = now()
    from final f
    where d.id = f.id
      and (d.price, d.adj, d.raw, d.popularity, d.band_low, d.band_high, d.reasons)
          is distinct from
          (f.price, round(f.adj, 1), round(f.raw, 1), round(f.p, 4), round(-f.max_down, 1), round(f.max_up, 1), f.reasons)
    returning d.id, d.price, d.adj
  ),
  hist as (
    insert into public.price_history (dish_id, price, adj)
    select u.id, u.price, u.adj from upd u join old o on o.id = u.id where o.price <> u.price
    returning 1
  )
  select count(*) into changed from hist;

  return changed;
end
$$;

-- RLS + grants (docs/spec/security.md)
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

revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Seed (docs/spec/seed.md) — idempotent, same content as supabase/seed_reset.sql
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
