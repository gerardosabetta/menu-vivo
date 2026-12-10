-- Stock-outs, restock countdown and admin ingredient actions (user request). See docs/decisions.md D15.

-- Days of cover a restock buys, per ingredient (the seed's cover, so the pricing story keeps its shape)
alter table public.ingredients add column if not exists target_cover numeric not null default 2;
update public.ingredients set target_cover = v.c from (values
  ('pollo',0.85),('carne_picada',1.61),('bife',1.35),('ricota',3.11),('muzzarella',1.75),
  ('provolone',0.83),('chorizo',1.82),('verdura',4.29),('huevos',3.16),('pan',0.81)) as v(id, c)
where ingredients.id = v.id;

-- A dish can be ordered only if every ingredient has at least one portion left
create function public.dish_available(p_dish_id text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1 from public.dish_ingredients di join public.ingredients i on i.id = di.ingredient_id
    where di.dish_id = p_dish_id and i.stock < di.qty)
$$;

-- Snapshots now carry `available` per dish (and expires_on per ingredient for /admin)
create or replace function public.menu_public() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'at', now(),
    'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
    'dishes', (select jsonb_agg((to_jsonb(d) - 'updated_at') || jsonb_build_object('available', public.dish_available(d.id)) order by d.sales_today desc, d.id)
               from public.dishes d))
$$;

create or replace function public.menu_snapshot() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'at', now(),
    'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
    'dishes', (select jsonb_agg((to_jsonb(d) - 'updated_at') || jsonb_build_object('available', public.dish_available(d.id)) order by d.sales_today desc, d.id)
               from public.dishes d),
    'ingredients', (select jsonb_agg(jsonb_build_object(
                       'id', i.id, 'name', i.name, 'unit', i.unit, 'stock', i.stock, 'expires_on', i.expires_on,
                       'days', i.expires_on - public.today()) order by i.expires_on, i.id)
                    from public.ingredients i),
    'orders', (select jsonb_build_object(
                  'count', count(*),
                  'revenue', coalesce(sum(o.price), 0),
                  'revenue_base', coalesce(sum(o.base_price), 0),
                  'recent', coalesce((
                    select jsonb_agg(r order by r.id desc) from (
                      select o2.id, o2.dish_id, d.name, o2.price, o2.base_price, o2.created_at as at,
                             case when o2.user_id is null then null
                                  when u.is_anonymous then 'invitado'
                                  else split_part(u.email, '@', 1) end as who
                      from public.orders o2 join public.dishes d on d.id = o2.dish_id
                      left join auth.users u on u.id = o2.user_id
                      order by o2.id desc limit 12) r), '[]'::jsonb))
               from public.orders o)
  )
$$;

-- Staff: tell every screen a restock is coming (toast countdown). Does not change data.
create function public.announce_restock(p_ingredient_id text, p_seconds int default 4) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
begin
  if not public.is_staff() then raise exception 'staff_only'; end if;
  select name into v_name from public.ingredients where id = p_ingredient_id;
  if v_name is null then raise exception 'unknown_ingredient'; end if;
  perform realtime.send(
    payload => jsonb_build_object('ingredient_id', p_ingredient_id, 'name', v_name, 'seconds', p_seconds),
    event => 'restock', topic => 'menu', private => false);
end
$$;

-- Staff: restock to target_cover days of current use (or an explicit amount)
create function public.admin_restock(p_ingredient_id text, p_stock numeric default null) returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_use numeric;
  v_stock numeric;
begin
  if not public.is_staff() then raise exception 'staff_only'; end if;
  perform pg_advisory_xact_lock(4242);

  select coalesce(sum(greatest(d.sales_today, 1) * di.qty), 0) into v_use
  from public.dish_ingredients di join public.dishes d on d.id = di.dish_id
  where di.ingredient_id = p_ingredient_id;

  update public.ingredients
  set stock = coalesce(p_stock, round(greatest(target_cover * v_use, 1), 2))
  where id = p_ingredient_id
  returning stock into v_stock;
  if v_stock is null then raise exception 'unknown_ingredient'; end if;

  perform pgmq.send('reprice', jsonb_build_object('restock', p_ingredient_id));
  return v_stock;
end
$$;

-- Staff: change an ingredient's expiry date (reprices through the queue)
create function public.admin_set_expiry(p_ingredient_id text, p_expires_on date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'staff_only'; end if;
  update public.ingredients set expires_on = p_expires_on where id = p_ingredient_id;
  if not found then raise exception 'unknown_ingredient'; end if;
  perform pgmq.send('reprice', jsonb_build_object('expiry', p_ingredient_id));
end
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to authenticated;
grant execute on function public.admin_snapshot() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.announce_restock(text, int) to authenticated;
grant execute on function public.admin_restock(text, numeric) to authenticated;
grant execute on function public.admin_set_expiry(text, date) to authenticated;
-- Public menu (same content as the public broadcast) for the first load of / and /screen
grant execute on function public.menu_public() to anon, authenticated;
grant execute on function public.restock(text, numeric) to service_role;
grant execute on function public.restock_all(jsonb) to service_role;
