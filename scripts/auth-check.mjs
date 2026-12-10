// Checks the access matrix: signed-out vs guest vs real account.
// Usage: node --env-file=.env.local scripts/auth-check.mjs <staff-email> <staff-password>
import { createClient } from '@supabase/supabase-js';
const [email, password] = process.argv.slice(2);
const mk = () => createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const res = (r) => (r.error ? `DENIED (${r.error.message})` : 'ok');

async function adminChannel(c, label) {
  await c.realtime.setAuth();
  let got = 0;
  const ch = c.channel('admin', { config: { private: true } }).on('broadcast', { event: 'snapshot' }, () => got++);
  const status = await new Promise((r) => { ch.subscribe((s, err) => { if (s !== 'SUBSCRIBED' && s !== 'CLOSED') r(`${s} ${err?.message ?? ''}`); if (s === 'SUBSCRIBED') r(s); }); setTimeout(() => r('timeout'), 6000); });
  await new Promise((r) => setTimeout(r, 5000)); // simulator keeps broadcasts flowing
  console.log(`${label} admin channel: ${status}, snapshots received: ${got}`);
  await c.removeChannel(ch);
}

const out = mk();
console.log('signed-out place_order:', res(await out.rpc('place_order', { p_dish_id: 'flan' })));
console.log('signed-out admin_snapshot:', res(await out.rpc('admin_snapshot')));

const guest = mk();
await guest.auth.signInAnonymously();
console.log('guest place_order:', res(await guest.rpc('place_order', { p_dish_id: 'flan' })));
console.log('guest admin_snapshot:', res(await guest.rpc('admin_snapshot')));
await adminChannel(guest, 'guest');

const staff = mk();
let r = await staff.auth.signInWithPassword({ email, password });
if (r.error) r = await staff.auth.signUp({ email, password });
if (r.error) throw r.error;
console.log('staff place_order:', res(await staff.rpc('place_order', { p_dish_id: 'flan' })));
const snap = await staff.rpc('admin_snapshot');
console.log('staff admin_snapshot:', res(snap), snap.data ? `orders=${snap.data.orders.count} recent[0].who=${snap.data.orders.recent[0]?.who}` : '');
await adminChannel(staff, 'staff');
process.exit(0);
