# Decisions

Gaps or ambiguities in the PRD and how we resolve them. Add a row when you make a call mid-build; do not stop to ask.

| # | Gap | Decision | Why |
|---|---|---|---|
| D1 | `current_date` is UTC on Supabase. Rosario is UTC−3, so the date flips at 21:00 local — during the demo's "11 pm" story. | Add `public.today()` = `(now() at time zone 'America/Argentina/Buenos_Aires')::date`, `stable`. Use it everywhere the PRD says `current_date` (pricing and seed). | Expiry should follow the restaurant's calendar, not UTC. Without it, verdura "expires tomorrow" turns into "today" at 21:00. |
| D2 | "Across all active dishes" — schema has no `active` column. | All rows in `dishes` are active. | Matches the schema; no new column. |
| D3 | Reasons: which ones, what wording. | Per ingredient of the dish, in this order: **expiry** `e > 0` → down, `"{Name} vence hoy"` (days ≤ 0) / `"vence mañana"` (1) / `"vence en N días"`; **waste** `w > 0` → down, `"Sobra {name}: alcanza {cover:.1} días, vence en {days}"`; **scarcity** `sc > 0` → up, `"Queda poco {name}: {cover:.1} días"`. Then **hot** `> 0` → up, `"Top {puesto} en ventas"`. Lowercase name mid-sentence. Dedupe by text. | Matches the PRD examples; every non-zero term in the formula gets a chip, so the math line and the chips agree. |
| D4 | PRD says broadcast only when a price changes, but an order can move the ranking without changing any price. | `reprice_all()` broadcasts when ≥ 1 price changed. `place_order` (Phase 1) / `drain_reprice` (Phase 3) also call `broadcast_menu()` when `reprice_all()` returned 0. Still one message per order/batch. | The demo needs the ranking to reshuffle on every order. |
| D5 | Sign of `band_low`. | `band_low = -max_down(p)` (negative), `band_high = +max_up(p)`. Percent units. | The UI draws them straight on the −45…+25 axis. |
| D6 | `sales_today` never resets. | Out of scope for the event. If Phase 3 has spare minutes: cron at 04:00 local resets `sales_today = 0` and reprices. | Not in PRD; would change the demo state mid-event. |
| D7 | Rounding of `price` at exact `.5`. | Postgres `round(numeric)` (half away from zero). The oracle script mirrors it. Never round on `float8`. | Oracle and DB must agree exactly. |
| D8 | Public vs private broadcast. | Public channel, `realtime.send(..., private => false)`. | No auth in the app; anon clients must receive. The payload is the public menu anyway. |
| D9 | Phase 4 `forecast_day()` vs "execute only on `place_order`". | Preferred: compute forecast inside `broadcast_menu()` and ship it in the snapshot; no new grant. Fallback if short on time: grant execute on `forecast_day()` (read-only, `stable`) and note the exception here. | Keeps the security rule intact when possible. |
| D10 | Expired ingredients (days ≤ 0). | No blocking — formula gives `e = 1`, `w = 1` → max discount. Dishes stay orderable while stock > 0. | PRD has no "expired = unavailable" rule; selling it cheap is the point. |
| D12 | Deadlocks: `place_order` updates its dish row, then `reprice_all()` updates every dish row. Two concurrent orders for different dishes can deadlock. | `place_order` and `reprice_all()` both take `pg_advisory_xact_lock(4242)` first. Orders run one at a time (a few ms each). | Simplest correct fix; throughput is irrelevant for a demo. |
| D11 | Dish with no ingredients (`max` over empty set). | `coalesce(down, 0)`, `coalesce(up_sc, 0)`. | All seeded dishes have recipes; this only prevents a null price. |
