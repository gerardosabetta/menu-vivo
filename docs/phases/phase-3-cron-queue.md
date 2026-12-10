# Phase 3 — Cron + queue debounce

**Budget:** 15 min (minute 60 → 75) · **PRD:** §7 Phase 3 · **Needs:** Phases 0–2 ✅ and live

**Done when:** a burst of 20 orders produces one or two broadcasts, not twenty, and prices still update within a few seconds.

## Tasks

### Enable extensions (Dashboard → Integrations, ≈1 min)
- [ ] `pg_cron`
- [ ] Supabase Queues (`pgmq`)

### Database — `supabase/migrations/0003_cron_queue.sql` (≈10 min)
- [ ] `select pgmq.create('reprice');`
- [ ] Change `place_order`: replace `perform public.reprice_all()` (and the fallback broadcast) with
  `perform pgmq.send('reprice', jsonb_build_object('dish_id', p_dish_id));`
  Stock and `sales_today` still update synchronously — the race guarantee from Phase 1 does not change.
- [ ] `public.drain_reprice()` (`security definer set search_path = ''`):
  1. read up to 1000 messages: `select msg_id from pgmq.read('reprice', 30, 1000)`
  2. none → return
  3. `perform public.reprice_all();` once; if it returned 0, `perform public.broadcast_menu();` (ranking moved)
  4. `pgmq.delete('reprice', <msg_ids>)` for the ids read
- [ ] `revoke execute on function public.drain_reprice() from public, anon, authenticated;`
- [ ] Cron jobs:
  ```sql
  select cron.schedule('reprice-tick',  '* * * * *',  $$select public.reprice_all();$$);
  select cron.schedule('reprice-drain', '3 seconds',  $$select public.drain_reprice();$$);
  ```
  Sub-minute schedules need Postgres ≥ 15.1.1.61 (new projects are). `reprice-tick` is what makes expiry advance with nobody ordering.
- [ ] `reprice_all()` already broadcasts only when a price changed, so the per-minute tick is silent on quiet minutes.

### Frontend (≈2 min)
- [ ] After `place_order` succeeds, show "Pedido recibido" immediately; the new price arrives with the next snapshot (≤ 3 s).

### Ship (≈2 min)
- [ ] Push, deploy

## Verify
```bash
for i in $(seq 1 20); do
  curl -s "$URL/rest/v1/rpc/place_order" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
    -H "Content-Type: application/json" -d '{"p_dish_id":"tarta"}' > /dev/null & done; wait
```
- Count `snapshot` events in the browser console (`useMenu` logs one line per event) → 1 or 2.
- `select count(*) from pgmq.q_reprice;` → 0 within a few seconds.
- `select jobname, status, start_time from cron.job_run_details order by start_time desc limit 10;` → `succeeded`.

## Cut first if over budget
1. Queue debounce → keep only the per-minute `reprice-tick` cron (still delivers the demo's closing line)
2. Never cut: nothing here is required. If Phase 3 is not ✅ at minute 80, revert to the Phase 2 migration state and submit.

## Then
Tick Phase 3 in [STATUS.md](../STATUS.md). Phase 4 only if it is before minute 75.
