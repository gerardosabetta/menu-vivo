-- /screen candle chart (user request): OHLC price candles per dish from price_history.
-- Buckets of p_seconds (date_bin); a bucket with no change carries the last price, so the chart is continuous.
-- Read-only, same data anon can already select from price_history. See docs/decisions.md D19.

create function public.price_candles(p_dish_id text, p_seconds int default 5, p_count int default 40)
returns table (t timestamptz, open int, high int, low int, close int)
language sql stable security definer set search_path = ''
as $$
  with params as (
    select make_interval(secs => greatest(1, least(p_seconds, 60))) as step,
           greatest(5, least(p_count, 120)) as n
  ),
  buckets as (
    select b.t, p.step
    from params p,
         generate_series(
           date_bin(p.step, now(), timestamptz '2000-01-01') - p.step * (p.n - 1),
           date_bin(p.step, now(), timestamptz '2000-01-01'),
           p.step) as b(t)
  )
  select b.t,
         o.p as open,
         greatest(o.p, coalesce(a.hi, o.p)) as high,
         least(o.p, coalesce(a.lo, o.p)) as low,
         coalesce(a.cl, o.p) as close
  from buckets b
  -- open = price in force when the bucket starts
  cross join lateral (
    select coalesce(
      (select h.price from public.price_history h
        where h.dish_id = p_dish_id and h.at < b.t order by h.at desc limit 1),
      (select h.price from public.price_history h
        where h.dish_id = p_dish_id and h.at >= b.t order by h.at limit 1),
      (select d.price from public.dishes d where d.id = p_dish_id)) as p
  ) o
  left join lateral (
    select max(h.price) as hi, min(h.price) as lo,
           (array_agg(h.price order by h.at desc))[1] as cl
    from public.price_history h
    where h.dish_id = p_dish_id and h.at >= b.t and h.at < b.t + b.step
  ) a on true
  order by b.t
$$;

grant execute on function public.price_candles(text, int, int) to anon, authenticated;
