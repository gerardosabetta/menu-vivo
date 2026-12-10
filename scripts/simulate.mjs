// Constant order traffic: ~5 orders/s through the public place_order RPC (same path as phones).
// When an order fails with out_of_stock, that ingredient is restocked 2 s later.
//
// Usage:
//   node --env-file=.env.local --env-file=.env.sim.local scripts/simulate.mjs [ordersPerSec=5] [restockDelayMs=2000]
//
// .env.sim.local (gitignored) must contain SUPABASE_SECRET_KEY — used ONLY for restock(), never shipped.
import { createClient } from '@supabase/supabase-js';

const RATE = Number(process.argv[2] ?? 5);
const RESTOCK_DELAY_MS = Number(process.argv[3] ?? 2000);
const url = process.env.VITE_SUPABASE_URL;
if (!process.env.SUPABASE_SECRET_KEY) throw new Error('SUPABASE_SECRET_KEY missing (.env.sim.local)');
const anon = createClient(url, process.env.VITE_SUPABASE_ANON_KEY);
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

// Demand shape: seed sales as base weight; discounts attract orders, increases repel them.
const BASE = { milanesa: 34, empanadas: 28, choripan: 22, bife_chorizo: 19, lomito: 14,
  provoleta: 12, ravioles: 9, flan: 7, cesar: 6, tarta: 4 };
// Restock target = the seed's days of cover, so the pricing story keeps its shape over time.
const COVER_DAYS = { pollo: 0.85, carne_picada: 1.61, bife: 1.35, ricota: 3.11, muzzarella: 1.75,
  provolone: 0.83, chorizo: 1.82, verdura: 4.29, huevos: 3.16, pan: 0.81 };

const adj = Object.fromEntries(Object.keys(BASE).map((id) => [id, 0]));
const nameToId = new Map();
const restocking = new Set();
const stats = { ok: 0, out: 0, err: 0, restocks: 0, snapshots: 0 };

const { data: ings, error } = await anon.from('ingredients').select('id,name');
if (error) throw error;
for (const i of ings) nameToId.set(i.name, i.id);

const { data: dishes } = await anon.from('dishes').select('id,adj');
for (const d of dishes ?? []) adj[d.id] = Number(d.adj);

anon.channel('menu').on('broadcast', { event: 'snapshot' }, ({ payload }) => {
  stats.snapshots++;
  for (const d of payload.dishes) adj[d.id] = Number(d.adj);
}).subscribe();

function pickDish() {
  const entries = Object.entries(BASE).map(([id, w]) => [id, (w + 3) * Math.exp(-adj[id] / 12)]);
  let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of entries) if ((r -= w) <= 0) return id;
  return entries[0][0];
}

function scheduleRestock(ingredientName) {
  const id = nameToId.get(ingredientName);
  if (!id || restocking.has(id)) return;
  restocking.add(id);
  setTimeout(async () => {
    const { data, error } = await admin.rpc('restock', { p_ingredient_id: id, p_cover_days: COVER_DAYS[id] ?? 2 });
    restocking.delete(id);
    if (error) console.error(`restock ${id} failed: ${error.message}`);
    else {
      stats.restocks++;
      console.log(`  ↺ restocked ${ingredientName} → ${data}`);
    }
  }, RESTOCK_DELAY_MS);
}

async function placeOne() {
  const dish = pickDish();
  const { error } = await anon.rpc('place_order', { p_dish_id: dish });
  if (!error) return stats.ok++;
  const m = error.message.match(/^out_of_stock: (.+)$/);
  if (m) {
    stats.out++;
    scheduleRestock(m[1]);
  } else {
    stats.err++;
    console.error(`order ${dish} failed: ${error.message}`);
  }
}

setInterval(placeOne, 1000 / RATE);
setInterval(() => {
  console.log(`${new Date().toLocaleTimeString()}  ok=${stats.ok} sin_stock=${stats.out} err=${stats.err} restocks=${stats.restocks} snapshots=${stats.snapshots}`);
}, 5000);
console.log(`simulating ${RATE} orders/s, restock after ${RESTOCK_DELAY_MS} ms — Ctrl+C to stop`);
