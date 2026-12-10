// Simulated restaurant: constant customer orders + an admin who restocks what runs out.
//
// - Customers: SIM_CUSTOMERS (default 6) guests flagged sim=true (shown as sim-<hash>), ~3 orders/s total through place_order (same path as phones),
//   only for dishes still available; discounts attract orders.
// - Admin: signs in with a real account. Every second it checks stock; when an ingredient can no longer
//   cover a portion, it calls announce_restock (every screen shows "Restockeando X en 4, 3, 2, 1"),
//   waits the countdown, then admin_restock. Same RPCs as the /admin "Restockear" button.
//
// Usage:
//   node --env-file=.env.local --env-file=.env.sim.local scripts/simulate.mjs [ordersPerSec=3] [countdownSec=4]
// .env.sim.local (gitignored): SIM_STAFF_EMAIL, SIM_STAFF_PASSWORD — any real (non-guest) account.
import { createClient } from '@supabase/supabase-js';

const RATE = Number(process.argv[2] ?? 3);
const COUNTDOWN = Number(process.argv[3] ?? 4);
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key, SIM_STAFF_EMAIL, SIM_STAFF_PASSWORD } = process.env;
if (!SIM_STAFF_EMAIL || !SIM_STAFF_PASSWORD) throw new Error('SIM_STAFF_EMAIL / SIM_STAFF_PASSWORD missing (.env.sim.local)');

const CUSTOMERS = Number(process.env.SIM_CUSTOMERS ?? 6);
const mk = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: true } });
// Several simulated guests; user_metadata.sim = true makes them show as "sim-<hash>" in the feeds
const customers = [];
for (let i = 0; i < CUSTOMERS; i++) {
  const c = mk();
  const { error } = await c.auth.signInAnonymously({ options: { data: { sim: true } } });
  if (error) throw error;
  customers.push(c);
}
const customer = customers[0]; // also used for reads and the snapshot subscription
const admin = mk();

{
  let r = await admin.auth.signInWithPassword({ email: SIM_STAFF_EMAIL, password: SIM_STAFF_PASSWORD });
  if (r.error) r = await admin.auth.signUp({ email: SIM_STAFF_EMAIL, password: SIM_STAFF_PASSWORD });
  if (r.error) throw r.error;
}

// Demand shape: seed sales as base weight; discounts attract orders, increases repel them.
const BASE = { milanesa: 34, empanadas: 28, choripan: 22, bife_chorizo: 19, lomito: 14,
  provoleta: 12, ravioles: 9, flan: 7, cesar: 6, tarta: 4 };
const dishes = Object.fromEntries(Object.keys(BASE).map((id) => [id, { adj: 0, available: true }]));
const stats = { ok: 0, out: 0, err: 0, restocks: 0, snapshots: 0 };
const pending = new Set();
// Restock = enough for RESTOCK_ORDERS more orders of every dish that uses the ingredient
const RESTOCK_ORDERS = Number(process.env.SIM_RESTOCK_ORDERS ?? 20);
const RESTOCK_TO = {};

// An ingredient blocks a dish when stock < that dish's qty → restock once stock < the largest qty using it
const { data: recipe, error: recipeErr } = await customer.from('dish_ingredients').select('ingredient_id,qty');
if (recipeErr) throw recipeErr;
const threshold = {};
for (const r of recipe) threshold[r.ingredient_id] = Math.max(threshold[r.ingredient_id] ?? 0, Number(r.qty));
for (const r of recipe) RESTOCK_TO[r.ingredient_id] = +((RESTOCK_TO[r.ingredient_id] ?? 0) + RESTOCK_ORDERS * Number(r.qty)).toFixed(2);
console.log('restock amounts:', RESTOCK_TO);

function applySnapshot(s) {
  for (const d of s.dishes) if (dishes[d.id]) Object.assign(dishes[d.id], { adj: Number(d.adj), available: d.available !== false });
}
applySnapshot((await customer.rpc('menu_public')).data);
customer.channel('menu').on('broadcast', { event: 'snapshot' }, ({ payload }) => {
  stats.snapshots++;
  applySnapshot(payload);
}).subscribe();

function pickDish() {
  const entries = Object.entries(BASE)
    .filter(([id]) => dishes[id].available)
    .map(([id, w]) => [id, (w + 3) * Math.exp(-dishes[id].adj / 30)]);
  if (!entries.length) return null;
  let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of entries) if ((r -= w) <= 0) return id;
  return entries[0][0];
}

async function placeOne() {
  const dish = pickDish();
  if (!dish) return;
  const who = customers[Math.floor(Math.random() * customers.length)];
  const { error } = await who.rpc('place_order', { p_dish_id: dish });
  if (!error) return stats.ok++;
  if (error.message.startsWith('out_of_stock')) stats.out++; // snapshot lags ≤ 2 s behind stock
  else {
    stats.err++;
    console.error(`order ${dish} failed: ${error.message}`);
  }
}

async function adminRound() {
  const { data, error } = await admin.from('ingredients').select('id,name,stock');
  if (error) return console.error(`stock check failed: ${error.message}`);
  for (const i of data) {
    if (pending.has(i.id) || Number(i.stock) >= (threshold[i.id] ?? 0)) continue;
    pending.add(i.id);
    const a = await admin.rpc('announce_restock', { p_ingredient_id: i.id, p_seconds: COUNTDOWN });
    if (a.error) {
      pending.delete(i.id);
      console.error(`announce ${i.id} failed: ${a.error.message}`);
      continue;
    }
    console.log(`  ⏳ Restockeando ${i.name} en ${COUNTDOWN}…`);
    setTimeout(async () => {
      const r = await admin.rpc('admin_restock', { p_ingredient_id: i.id, p_stock: RESTOCK_TO[i.id] ?? null });
      pending.delete(i.id);
      if (r.error) return console.error(`restock ${i.id} failed: ${r.error.message}`);
      stats.restocks++;
      console.log(`  ✓ ${i.name} restockeado → ${r.data}`);
    }, COUNTDOWN * 1000);
  }
}

// Rate comes from sim_config (the /admin slider); the CLI arg is only the fallback. 0 = paused.
let rate = RATE;
async function loadRate() {
  const { data, error } = await admin.from('sim_config').select('orders_per_sec').eq('id', 1).single();
  if (error || !data) return;
  const r = Number(data.orders_per_sec);
  if (r !== rate) console.log(`  ⚙ ritmo → ${r === 0 ? 'en pausa' : `${r} pedidos/s`}`);
  rate = r;
}
await loadRate();
setInterval(loadRate, 2000);
(function tick() {
  if (rate > 0) placeOne();
  setTimeout(tick, rate > 0 ? 1000 / rate : 500);
})();
setInterval(adminRound, 1000);
setInterval(() => {
  const off = Object.entries(dishes).filter(([, d]) => !d.available).map(([id]) => id);
  console.log(`${new Date().toLocaleTimeString()}  ok=${stats.ok} sin_stock=${stats.out} err=${stats.err} restocks=${stats.restocks} snapshots=${stats.snapshots}  agotados=[${off.join(',')}]`);
}, 5000);
console.log(`simulating ${rate} orders/s (from /admin); admin restocks with a ${COUNTDOWN}s countdown — Ctrl+C to stop`);
