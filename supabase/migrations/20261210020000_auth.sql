-- Login: guests (anonymous sign-in) can order; real accounts (email + password) can also see /admin.
-- Admin data (orders, revenue, ingredients) leaves the public broadcast and moves to a private channel.
-- See docs/decisions.md D14.

alter table public.orders add column if not exists user_id uuid;

-- True for a signed-in, non-anonymous user
create function public.is_staff() returns boolean
language sql stable set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
$$;

create or replace function public.place_order(p_dish_id text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  -- Guests (anonymous sign-in) and real accounts can order; signed-out visitors cannot
  if auth.uid() is null then
    raise exception 'login_required';
  end if;

  perform pg_advisory_xact_lock(4242);

  if not exists (select 1 from public.dishes where id = p_dish_id) then
    raise exception 'unknown_dish';
  end if;

  for r in
    select i.name, i.stock, di.qty
    from public.ingredients i
    join public.dish_ingredients di on di.ingredient_id = i.id
    where di.dish_id = p_dish_id
    order by i.id
    for update of i
  loop
    if r.stock < r.qty then
      raise exception 'out_of_stock: %', r.name;
    end if;
  end loop;

  insert into public.orders (dish_id, user_id) values (p_dish_id, auth.uid());

  update public.ingredients i
  set stock = i.stock - di.qty
  from public.dish_ingredients di
  where di.ingredient_id = i.id and di.dish_id = p_dish_id;

  update public.dishes set sales_today = sales_today + 1 where id = p_dish_id;

  perform pgmq.send('reprice', jsonb_build_object('dish_id', p_dish_id));

  return jsonb_build_object('ok', true, 'dish_id', p_dish_id, 'queued', true);
end
$$;

-- Full admin snapshot, now with who ordered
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

-- Public menu only: what phones and the projector need
create function public.menu_public() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'at', now(),
    'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
    'dishes', (select jsonb_agg(to_jsonb(d) - 'updated_at' order by d.sales_today desc, d.id)
               from public.dishes d))
$$;

-- /admin initial load: staff only
create function public.admin_snapshot() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'staff_only';
  end if;
  return public.menu_snapshot();
end
$$;

-- One public message (menu) + one private message (admin) per batch
create or replace function public.broadcast_menu() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(payload => public.menu_public(),   event => 'snapshot', topic => 'menu',  private => false);
  perform realtime.send(payload => public.menu_snapshot(), event => 'snapshot', topic => 'admin', private => true);
end
$$;

-- Private channel `admin`: only real accounts may join and receive
drop policy if exists "staff receive admin" on realtime.messages;
create policy "staff receive admin" on realtime.messages
for select to authenticated
using (realtime.topic() = 'admin' and public.is_staff());

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to authenticated;
grant execute on function public.admin_snapshot() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.restock(text, numeric) to service_role;
grant execute on function public.restock_all(jsonb) to service_role;
