-- /admin demo controls (user request): reset the demo, set the simulator's orders per second.
-- See docs/decisions.md D18.

-- Simulator settings, read by scripts/simulate.mjs (signed in as staff) every 2 s
create table public.sim_config (
  id int primary key default 1 check (id = 1),
  orders_per_sec numeric not null default 3 check (orders_per_sec between 0 and 10),
  updated_at timestamptz not null default now()
);
insert into public.sim_config default values on conflict do nothing;
alter table public.sim_config enable row level security;
create policy "staff read" on public.sim_config for select to authenticated using (public.is_staff());
revoke insert, update, delete, truncate on public.sim_config from anon, authenticated;

create function public.admin_set_sim_rate(p_rate numeric) returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v numeric;
begin
  if not public.is_staff() then raise exception 'staff_only'; end if;
  update public.sim_config
  set orders_per_sec = greatest(0, least(10, round(p_rate, 1))), updated_at = now()
  where id = 1
  returning orders_per_sec into v;
  return v;
end
$$;

-- Back to the seed: no orders, no price history, seed stock / expiry / sales / policy, fresh prices
create function public.admin_reset_demo() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'staff_only'; end if;
  perform pg_advisory_xact_lock(4242);

  delete from public.orders where true;
  delete from public.price_history where true;

  update public.price_policy set down_cold = 40, down_star = 5, up_cold = 3, up_star = 20 where id = 1;

  update public.ingredients i set stock = v.stock, expires_on = public.today() + v.days
  from (values
    ('pollo', 8, 1), ('carne_picada', 9, 3), ('bife', 14, 4), ('ricota', 4.2, 2), ('muzzarella', 6, 6),
    ('provolone', 2, 10), ('chorizo', 40, 5), ('verdura', 9, 1), ('huevos', 360, 12), ('pan', 34, 2)
  ) as v(id, stock, days)
  where i.id = v.id;

  update public.dishes d set sales_today = v.sales
  from (values
    ('milanesa', 34), ('empanadas', 28), ('choripan', 22), ('bife_chorizo', 19), ('lomito', 14),
    ('provoleta', 12), ('ravioles', 9), ('flan', 7), ('cesar', 6), ('tarta', 4)
  ) as v(id, sales)
  where d.id = v.id;

  -- reprice_all() broadcasts if a price changed; broadcast anyway so the feed and counters clear
  if public.reprice_all() = 0 then
    perform public.broadcast_menu();
  end if;
end
$$;

revoke execute on function public.admin_set_sim_rate(numeric) from public, anon;
revoke execute on function public.admin_reset_demo() from public, anon;
grant execute on function public.admin_set_sim_rate(numeric) to authenticated;
grant execute on function public.admin_reset_demo() to authenticated;
