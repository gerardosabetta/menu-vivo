-- /screen live order feed (user request): the public snapshot carries the 8 latest orders,
-- without who ordered. See docs/decisions.md D16.

create or replace function public.menu_public() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'at', now(),
    'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
    'dishes', (select jsonb_agg((to_jsonb(d) - 'updated_at') || jsonb_build_object('available', public.dish_available(d.id)) order by d.sales_today desc, d.id)
               from public.dishes d),
    -- Latest orders for the projector feed: dish, price paid, time. No names (public screen).
    'recent', coalesce((
      select jsonb_agg(r order by r.id desc) from (
        select o.id, o.dish_id, d.name, o.price, o.base_price, o.created_at as at
        from public.orders o join public.dishes d on d.id = o.dish_id
        order by o.id desc limit 8) r), '[]'::jsonb))
$$;

grant execute on function public.menu_public() to anon, authenticated;
