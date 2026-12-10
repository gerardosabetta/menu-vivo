-- Simulator support: top up every ingredient to its target days of cover in one call.
-- Repricing goes through the pgmq debounce, so a restock costs at most one broadcast.
-- Service role only (scripts/simulate.mjs); never anon.

create function public.restock_all(p_cover jsonb) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  perform pg_advisory_xact_lock(4242);

  with usage as (
    select di.ingredient_id as id, sum(greatest(d.sales_today, 1) * di.qty) as daily_use
    from public.dish_ingredients di join public.dishes d on d.id = di.dish_id
    group by di.ingredient_id
  ),
  target as (
    select u.id, round((p_cover ->> u.id)::numeric * u.daily_use, 2) as stock
    from usage u
    where p_cover ? u.id
  ),
  upd as (
    update public.ingredients i set stock = t.stock
    from target t
    where i.id = t.id and i.stock < t.stock
    returning 1
  )
  select count(*) into n from upd;

  if n > 0 then
    perform pgmq.send('reprice', jsonb_build_object('restock', n));
  end if;
  return n;
end
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to anon, authenticated;
grant execute on function public.restock(text, numeric) to service_role;
grant execute on function public.restock_all(jsonb) to service_role;
