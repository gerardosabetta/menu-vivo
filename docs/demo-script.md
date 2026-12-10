# Demo script (90 seconds)

## Setup before going on stage
- Laptop A on the projector: `/screen`, full screen, zoomed so the QR is scannable from the back row
- Laptop A, second tab: Supabase SQL Editor with these lines ready:
  ```sql
  update price_policy set up_star = 30;
  ```
- Your phone on `/`, logged into nothing

## Reset before the demo
Run in the SQL Editor, then reload `/screen`:
```sql
delete from public.orders;
delete from public.price_history;
-- then paste supabase/seed_reset.sql (idempotent seed + select public.reprice_all();)
```
Check: tarta shows **Oferta del día at about −36 %**, milanesa is #1 at about +9 %.

## Script

| Time | Do | Say |
|---|---|---|
| 0:00 | Point at the ranking and the cone | "This menu prices itself. Popular dishes barely move; dishes that don't sell get cut hard." Trace the cone with your hand: narrow on the right, wide at the bottom left. |
| 0:15 | Point at the QR | "Scan it and order something." Wait for the first reshuffle. |
| 0:35 | Point at the tarta | "Verdura expires tomorrow and nobody orders the tarta. So the database cut it 36 %. Each chip is one term of the formula." Click the tarta dot → reasons + math line. |
| 0:55 | Switch to SQL Editor, run `update price_policy set up_star = 30;` | "I'm the owner. I allow stars to rise up to 30 %." Switch back: cone reshapes, phones reprice. |
| 1:15 | — | "There is no backend. Pricing, ordering, stock locking and the broadcasts are all Postgres. Turn off the frontend and at 11 pm the cron still discounts the tarta." |

## If something breaks
| Breaks | Say / do |
|---|---|
| Nobody scans | Order from your own phone 3–4 times on the tarta; it climbs the ranking. |
| Realtime stalls | Reload `/screen`. "The data is in Postgres; the page just reads it." |
| Venue Wi-Fi blocks websockets | Use your phone hotspot for laptop A. |
| A dish shows "sin stock" | That's the race guard working. "Two people tried the last unit; Postgres let one through." |
| Phase 2 not shipped | Skip the cone line and the policy update; demo ordering + Oferta del día only. |
| Phase 3 not shipped | Drop the "11 pm cron" claim. Close with "There is no backend: one RPC, everything else is Postgres." |
