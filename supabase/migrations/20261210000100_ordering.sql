-- Phase 1: ordering + live updates. See docs/phases/phase-1-ordering-realtime.md

-- One snapshot of the whole menu to topic `menu` (docs/spec/realtime-contract.md)
create function public.broadcast_menu() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(
    payload => jsonb_build_object(
      'at', now(),
      'policy', (select to_jsonb(p) - 'id' from public.price_policy p where p.id = 1),
      'dishes', (select jsonb_agg(to_jsonb(d) - 'updated_at' order by d.sales_today desc, d.id)
                 from public.dishes d)),
    event   => 'snapshot',
    topic   => 'menu',
    private => false);
end
$$;

-- reprice_all() now takes a global lock and broadcasts once when any price changed
create or replace function public.reprice_all() returns int
language plpgsql security definer set search_path = ''
as $$
declare
  changed int;
begin
  -- Serialize all repricing and ordering: reprice_all updates every dish row (docs/decisions.md D12)
  perform pg_advisory_xact_lock(4242);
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

  if changed > 0 then
    perform public.broadcast_menu();
  end if;

  return changed;
end
$$;

create function public.place_order(p_dish_id text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  changed int;
  new_price int;
begin
  -- Same lock as reprice_all: orders run one at a time, no deadlocks on dish rows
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

  insert into public.orders (dish_id) values (p_dish_id);

  update public.ingredients i
  set stock = i.stock - di.qty
  from public.dish_ingredients di
  where di.ingredient_id = i.id and di.dish_id = p_dish_id;

  update public.dishes set sales_today = sales_today + 1 where id = p_dish_id;

  changed := public.reprice_all();
  if changed = 0 then
    perform public.broadcast_menu();  -- ranking moved even if no price did (docs/decisions.md D4)
  end if;

  select price into new_price from public.dishes where id = p_dish_id;
  return jsonb_build_object('ok', true, 'dish_id', p_dish_id, 'price', new_price);
end
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to anon, authenticated;
