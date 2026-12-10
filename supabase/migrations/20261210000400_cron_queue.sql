-- Phase 3: repricing off the order path (pgmq debounce) + per-minute tick (pg_cron).
-- See docs/phases/phase-3-cron-queue.md

create extension if not exists pg_cron;
create extension if not exists pgmq;

select pgmq.create('reprice');

-- place_order: same race-safe stock logic; repricing is now enqueued, not done inline
create or replace function public.place_order(p_dish_id text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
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

  perform pgmq.send('reprice', jsonb_build_object('dish_id', p_dish_id));

  return jsonb_build_object('ok', true, 'dish_id', p_dish_id, 'queued', true);
end
$$;

-- Drain the queue: one reprice + one broadcast per batch, however many orders arrived
create function public.drain_reprice() returns int
language plpgsql security definer set search_path = ''
as $$
declare
  ids bigint[];
begin
  select array_agg(m.msg_id) into ids from pgmq.read('reprice', 30, 10000) m;
  if ids is null then
    return 0;
  end if;

  if public.reprice_all() = 0 then
    perform public.broadcast_menu();  -- ranking moved even if no price did
  end if;

  perform pgmq.delete('reprice', ids);
  return cardinality(ids);
end
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to anon, authenticated;
grant execute on function public.restock(text, numeric) to service_role;

select cron.schedule('reprice-tick',  '* * * * *', $$select public.reprice_all();$$);
select cron.schedule('reprice-drain', '2 seconds', $$select public.drain_reprice();$$);
