-- Simulator support: restock an ingredient to N days of cover at the current daily use.
-- Callable only with the service role (scripts/simulate.mjs runs locally); never by anon.

create function public.restock(p_ingredient_id text, p_cover_days numeric) returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  daily_use numeric;
  new_stock numeric;
begin
  perform pg_advisory_xact_lock(4242);

  select coalesce(sum(greatest(d.sales_today, 1) * di.qty), 0) into daily_use
  from public.dish_ingredients di join public.dishes d on d.id = di.dish_id
  where di.ingredient_id = p_ingredient_id;

  new_stock := round(greatest(p_cover_days * daily_use, 1), 2);
  update public.ingredients set stock = new_stock where id = p_ingredient_id;

  if public.reprice_all() = 0 then
    perform public.broadcast_menu();
  end if;
  return new_stock;
end
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to anon, authenticated;
grant execute on function public.restock(text, numeric) to service_role;
