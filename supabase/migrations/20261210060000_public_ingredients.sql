-- /screen ingredients panel (user request): the public snapshot carries ingredient stock and expiry.
-- `low` = at least one dish can no longer be made with what is left.

create or replace function public.menu_public() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'at', now(),
    'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
    'dishes', (select jsonb_agg((to_jsonb(d) - 'updated_at') || jsonb_build_object('available', public.dish_available(d.id)) order by d.sales_today desc, d.id)
               from public.dishes d),
    -- Ingredient state for the projector (stock + days to expiry); same data anon can already select
    'ingredients', (select jsonb_agg(jsonb_build_object(
                       'id', i.id, 'name', i.name, 'unit', i.unit, 'stock', i.stock,
                       'days', i.expires_on - public.today(),
                       'low', exists (select 1 from public.dish_ingredients di
                                      where di.ingredient_id = i.id and i.stock < di.qty))
                     order by i.expires_on, i.id)
                    from public.ingredients i),
    -- Latest orders for the projector feed: dish, price paid, time, display name (D17).
    'recent', coalesce((
      select jsonb_agg(r order by r.id desc) from (
        select o.id, o.dish_id, d.name, o.price, o.base_price, o.created_at as at,
               public.display_name(o.user_id) as who
        from public.orders o join public.dishes d on d.id = o.dish_id
        order by o.id desc limit 8) r), '[]'::jsonb))
$$;

grant execute on function public.menu_public() to anon, authenticated;
