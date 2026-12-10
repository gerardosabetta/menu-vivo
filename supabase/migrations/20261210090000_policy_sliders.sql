-- /admin pricing-policy sliders (user request): staff can change price_policy from the browser.
-- The existing trigger on price_policy reprices everything and broadcasts. See docs/decisions.md D20.

create function public.admin_set_policy(
  p_down_cold numeric, p_down_star numeric, p_up_cold numeric, p_up_star numeric
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'staff_only'; end if;
  update public.price_policy set
    down_cold = greatest(0, least(60, round(p_down_cold))),
    down_star = greatest(0, least(60, round(p_down_star))),
    up_cold   = greatest(0, least(40, round(p_up_cold))),
    up_star   = greatest(0, least(40, round(p_up_star)))
  where id = 1;
end
$$;

revoke execute on function public.admin_set_policy(numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.admin_set_policy(numeric, numeric, numeric, numeric) to authenticated;
