// Subscribes to the `menu` broadcast, places N orders, reports snapshot count and latency.
// Usage: node --env-file=.env.local scripts/realtime-check.mjs [dish_id] [n]
import { createClient } from '@supabase/supabase-js';

const [dish = 'tarta', n = '1'] = process.argv.slice(2);
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

// Ordering requires a login: sign in as a guest, like a phone that taps "Entrar como invitado"
const { error: authError } = await supabase.auth.signInAnonymously();
if (authError) throw authError;

let t0 = 0;
let count = 0;
const channel = supabase.channel('menu').on('broadcast', { event: 'snapshot' }, ({ payload }) => {
  count++;
  const d = payload.dishes.find((x) => x.id === dish);
  const rank = payload.dishes.findIndex((x) => x.id === dish) + 1;
  console.log(`snapshot #${count} +${Date.now() - t0} ms  ${dish}: #${rank} sales=${d.sales_today} price=${d.price} adj=${d.adj}`);
});

await new Promise((res) => channel.subscribe((s) => s === 'SUBSCRIBED' && res()));
t0 = Date.now();
const results = await Promise.all(
  Array.from({ length: Number(n) }, () => supabase.rpc('place_order', { p_dish_id: dish })),
);
const ok = results.filter((r) => !r.error).length;
console.log(`orders: ${ok} ok, ${results.length - ok} failed (${Date.now() - t0} ms)`);
await new Promise((r) => setTimeout(r, 6000));
console.log(`total snapshots: ${count}`);
await supabase.removeChannel(channel);
process.exit(0);
