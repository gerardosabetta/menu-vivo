-- /admin backoffice: the snapshot also carries order totals, the latest orders and ingredient state.
-- Still one broadcast per batch; extra keys are ignored by existing clients (/ and /screen).

-- Price paid at order time. Filled by trigger so place_order() stays untouched.
alter table public.orders add column if not exists price int, add column if not exists base_price int;

create or replace function public.orders_fill_price() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  select d.price, d.base_price into new.price, new.base_price
  from public.dishes d where d.id = new.dish_id;
  return new;
end
$$;

drop trigger if exists orders_fill_price on public.orders;
create trigger orders_fill_price before insert on public.orders
for each row execute function public.orders_fill_price();

-- Backfill older orders with the current price (best available approximation)
update public.orders o set price = d.price, base_price = d.base_price
from public.dishes d where d.id = o.dish_id and o.price is null;

-- Full snapshot as jsonb: the broadcast payload and the /admin initial load share it
create or replace function public.menu_snapshot() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'at', now(),
    'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
    'dishes', (select jsonb_agg(to_jsonb(d) - 'updated_at' order by d.sales_today desc, d.id)
               from public.dishes d),
    'ingredients', (select jsonb_agg(jsonb_build_object(
                       'id', i.id, 'name', i.name, 'unit', i.unit, 'stock', i.stock,
                       'days', i.expires_on - public.today()) order by i.expires_on, i.id)
                    from public.ingredients i),
    'orders', (select jsonb_build_object(
                  'count', count(*),
                  'revenue', coalesce(sum(o.price), 0),
                  'revenue_base', coalesce(sum(o.base_price), 0),
                  'recent', coalesce((
                    select jsonb_agg(r order by r.id desc) from (
                      select o2.id, o2.dish_id, d.name, o2.price, o2.base_price, o2.created_at as at
                      from public.orders o2 join public.dishes d on d.id = o2.dish_id
                      order by o2.id desc limit 12) r), '[]'::jsonb))
               from public.orders o)
  )
$$;

create or replace function public.broadcast_menu() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(
    payload => public.menu_snapshot(),
    event   => 'snapshot',
    topic   => 'menu',
    private => false);
end
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to anon, authenticated;
-- Read-only exception (docs/decisions.md D13): /admin initial load without waiting for a broadcast
grant execute on function public.menu_snapshot() to anon, authenticated;
grant execute on function public.restock(text, numeric) to service_role;
grant execute on function public.restock_all(jsonb) to service_role;
