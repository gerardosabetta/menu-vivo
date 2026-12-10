-- Order display names on /screen and /admin (user request). See docs/decisions.md D17.
--   simulated guest (user_metadata.sim = true) → sim-<6 hex>
--   real anonymous guest                       → anon-<6 hex>
--   signed-in account (Google)                 → its name (full_name / name / email local part)
--   orders from before login existed           → null

create function public.display_name(p_user_id uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when u.id is null then null
    when coalesce(u.raw_user_meta_data ->> 'sim', '') = 'true' then 'sim-' || left(md5(u.id::text), 6)
    when u.is_anonymous then 'anon-' || left(md5(u.id::text), 6)
    else coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1))
  end
  from (select p_user_id as id) x
  left join auth.users u on u.id = x.id
$$;

create or replace function public.menu_public() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'at', now(),
    'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
    'dishes', (select jsonb_agg((to_jsonb(d) - 'updated_at') || jsonb_build_object('available', public.dish_available(d.id)) order by d.sales_today desc, d.id)
               from public.dishes d),
    -- Latest orders for the projector feed: dish, price paid, time, display name (D17).
    'recent', coalesce((
      select jsonb_agg(r order by r.id desc) from (
        select o.id, o.dish_id, d.name, o.price, o.base_price, o.created_at as at,
               public.display_name(o.user_id) as who
        from public.orders o join public.dishes d on d.id = o.dish_id
        order by o.id desc limit 8) r), '[]'::jsonb))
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
                             public.display_name(o2.user_id) as who
                      from public.orders o2 join public.dishes d on d.id = o2.dish_id
                      left join auth.users u on u.id = o2.user_id
                      order by o2.id desc limit 12) r), '[]'::jsonb))
               from public.orders o)
  )
$$;

revoke execute on function public.display_name(uuid) from public, anon, authenticated;
grant execute on function public.menu_public() to anon, authenticated;
