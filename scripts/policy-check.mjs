// Listens to `menu` snapshots and prints policy + milanesa price. Usage: node --env-file=.env.local scripts/policy-check.mjs
import { createClient } from '@supabase/supabase-js';
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
const ch = supabase.channel('menu').on('broadcast', { event: 'snapshot' }, ({ payload }) => {
  const m = payload.dishes.find((d) => d.id === 'milanesa');
  console.log(`snapshot policy=${JSON.stringify(payload.policy)} milanesa=${m.price} (${m.adj}%) band=[${m.band_low}, ${m.band_high}]`);
});
await new Promise((r) => ch.subscribe((s) => s === 'SUBSCRIBED' && r()));
console.log('subscribed');
setTimeout(() => process.exit(0), Number(process.env.WAIT_MS ?? 12000));
