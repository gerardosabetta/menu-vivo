# Realtime contract

One channel, one event, one payload. The database sends it; every page listens to it.

| | |
|---|---|
| Topic | `menu` |
| Event | `snapshot` |
| Channel type | **public** (`private => false`) — there is no auth, so anon clients must be able to join |
| Sender | `public.broadcast_menu()` only |
| When | end of `reprice_all()` if any price changed; `place_order` / `drain_reprice` if ranking moved without a price change; policy trigger always |

## Payload
```json
{
  "at": "2026-12-10T22:15:03.123Z",
  "policy": { "down_cold": 40, "down_star": 5, "up_cold": 3, "up_star": 20 },
  "dishes": [
    {
      "id": "tarta", "name": "Tarta de verduras",
      "base_price": 9400, "price": 5950, "sales_today": 4,
      "adj": -36.5, "raw": -36.5, "popularity": 0,
      "band_low": -40, "band_high": 3,
      "reasons": [{ "kind": "down", "text": "Verdura de hoja vence mañana" }]
    }
  ]
}
```
`dishes` is ordered by `sales_today desc, id`. The UI never sorts on its own — it renders the order it gets, so `/` and `/screen` always agree.

TypeScript (`src/lib/types.ts`):
```ts
export type Reason = { kind: 'up' | 'down'; text: string };
export type Dish = {
  id: string; name: string; base_price: number; price: number; sales_today: number;
  adj: number; raw: number; popularity: number; band_low: number; band_high: number;
  reasons: Reason[];
};
export type Policy = { down_cold: number; down_star: number; up_cold: number; up_star: number };
export type Snapshot = { at: string; policy: Policy; dishes: Dish[] };
```

## Sender
```sql
create or replace function public.broadcast_menu() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    payload => jsonb_build_object(
      'at', now(),
      'policy', (select to_jsonb(p) - 'id' from public.price_policy p where id = 1),
      'dishes', (select jsonb_agg(to_jsonb(d) - 'updated_at' order by d.sales_today desc, d.id)
                 from public.dishes d)),
    event   => 'snapshot',
    topic   => 'menu',
    private => false);
end $$;
revoke execute on function public.broadcast_menu() from public, anon, authenticated;
```

## Receiver
```ts
const channel = supabase
  .channel('menu')
  .on('broadcast', { event: 'snapshot' }, ({ payload }) => setSnapshot(payload as Snapshot))
  .subscribe((status) => { if (status === 'SUBSCRIBED') refetch(); });
```
`refetch()` = initial load from tables (`dishes` + `price_policy`) shaped as a `Snapshot`. Calling it on every `SUBSCRIBED` covers reconnects.

## Gotchas
- `realtime.send` defaults to `private => true`. A private broadcast never reaches a public channel. Pass `false`.
- Supabase docs: a client must have connected over WebSocket once that day before database broadcasts work (it creates the daily `realtime.messages` partition). Open `/screen` before testing a cron-only broadcast.
- `realtime.send` writes inside the caller's transaction: if `place_order` fails, nothing is broadcast.
