-- Phase 2: changing price_policy reprices everything and broadcasts once.
-- See docs/phases/phase-2-visible-rule.md

create function public.on_policy_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- reprice_all() broadcasts when a price changed; otherwise broadcast anyway, the cone changed
  if public.reprice_all() = 0 then
    perform public.broadcast_menu();
  end if;
  return null;
end
$$;

create trigger price_policy_reprice
after update on public.price_policy
for each row execute function public.on_policy_change();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(text) to anon, authenticated;
