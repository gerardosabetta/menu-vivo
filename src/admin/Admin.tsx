import { useEffect, useMemo, useRef, useState } from 'react';
import { Cone } from '../components/Cone';
import { money } from '../lib/format';
import { AXIS_MIN, AXIS_SPAN } from '../lib/scale';
import { offerOfTheDay } from '../lib/useMenu';
import type { Dish } from '../lib/types';
import { useAdminSnapshot, type AdminIngredient, type AdminOrder } from './useAdminSnapshot';
import './admin.css';
import { AccountChip } from '../components/Login';
import { useToasts } from '../components/Toasts';
import { DemoControls } from './DemoControls';
import { supabase } from '../lib/supabase';

const ROW_H = 44;
const toX = (v: number) => ((v - AXIS_MIN) / AXIS_SPAN) * 100;
const pct = (a: number) =>
  `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a).toFixed(1).replace('.', ',')}%`;
const tone = (a: number) => (a < -0.5 ? 'd' : a > 0.5 ? 'u' : '');
const num = (n: number) => (+n.toFixed(1)).toLocaleString('es-AR');
const ago = (iso: string, now: number) => {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  return s < 60 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`;
};

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export default function Admin() {
  const { snapshot, error, live, receivedAt } = useAdminSnapshot();
  const [selected, setSelected] = useState<string | null>(null);
  const now = useNow();

  const dishes = snapshot?.dishes ?? [];
  const offer = offerOfTheDay(dishes);
  const selId = selected ?? offer?.id ?? dishes[0]?.id ?? null;
  const sel = dishes.find((d) => d.id === selId) ?? null;

  return (
    <div className="adm">
      <header className="adm-bar">
        <div className="in">
          <div className="logo"><i /><span>Menú vivo</span></div>
          <nav className="seg" aria-label="Vista">
            <a href="/admin" className="on">Backoffice</a>
            <a href="/">Cliente</a>
            <a href="/screen">Pantalla</a>
          </nav>
          <AccountChip />
          <div className="live">
            <span className={`dot ${live ? '' : 'off'}`} />
            <span className="t">
              {live ? 'En vivo' : 'Reconectando…'}
              {receivedAt > 0 && ` · actualizado ${ago(new Date(receivedAt).toISOString(), now)}`}
            </span>
          </div>
        </div>
      </header>

      <main className="bo">
        <div className="ph">
          <div>
            <h1>Servicio de hoy</h1>
            <p>Precios recalculados en Postgres con cada lote de pedidos</p>
          </div>
        </div>

        {error && <p className="err">No se pudo cargar: {error}</p>}
        {!snapshot && !error && <p className="mu">Cargando…</p>}

        {snapshot && (
          <>
            <Stats snapshot={snapshot} dishes={dishes} offer={offer} />

            <div className="grid">
              <section className="pn">
                <div className="hd">
                  <h2>Cono de precios</h2>
                  <span className="mu sm">cuanto más popular, menos se mueve</span>
                </div>
                <Cone policy={snapshot.policy} dishes={dishes} selected={selId} onSelect={setSelected} />
                {sel && <Why dish={sel} />}
              </section>

              <section className="pn">
                <div className="hd">
                  <h2>Pedidos en vivo</h2>
                  {snapshot.orders.recent[0] && (
                    <span className="mu num xs">último #{String(snapshot.orders.recent[0].id).padStart(4, '0')}</span>
                  )}
                </div>
                <Feed orders={snapshot.orders.recent} now={now} />
              </section>
            </div>

            <div className="two">
              <section className="pn">
                <div className="hd">
                  <h2>Ranking por ventas</h2>
                  <span className="mu sm">tocá un plato para ver por qué</span>
                </div>
                <Ranking dishes={dishes} selected={selId} onSelect={setSelected} />
              </section>

              <section className="pn">
                <div className="hd">
                  <h2>Ingredientes</h2>
                  <span className="mu sm">stock · vence</span>
                </div>
                <Ingredients items={snapshot.ingredients} />
                <Policy policy={snapshot.policy} />
                <DemoControls />
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Stats({
  snapshot,
  dishes,
  offer,
}: {
  snapshot: NonNullable<ReturnType<typeof useAdminSnapshot>['snapshot']>;
  dishes: Dish[];
  offer: Dish | null;
}) {
  const { count, revenue, revenue_base } = snapshot.orders;
  const delta = revenue_base ? ((revenue - revenue_base) / revenue_base) * 100 : 0;
  const expiring = snapshot.ingredients.filter((i) => i.days <= 2 && i.unit === 'kg');
  const kg = expiring.reduce((a, i) => a + Number(i.stock), 0);
  const offers = dishes.filter((d) => d.adj <= -3).length;

  return (
    <div className="stats">
      <div className="st">
        <span>Pedidos</span>
        <b className="num">{count.toLocaleString('es-AR')}</b>
        <small>desde el último reinicio</small>
      </div>
      <div className="st">
        <span>Ingresos</span>
        <b className="num">{money(revenue)}</b>
        <small className={tone(delta)}>
          {revenue_base ? `${pct(delta)} vs precio de carta` : 'sin pedidos todavía'}
        </small>
      </div>
      <div className="st">
        <span>Por vencer (≤ 2 días)</span>
        <b className="num">{num(kg)} kg</b>
        <small>{expiring.map((i) => i.name.toLowerCase()).join(', ') || 'nada por vencer'}</small>
      </div>
      <div className="st">
        <span>Ofertas activas</span>
        <b className="num">{offers}</b>
        <small className={offer ? 'd' : ''}>
          {offer ? `Oferta del día: ${offer.name} ${pct(offer.adj)}` : 'ningún plato con −3% o más'}
        </small>
      </div>
    </div>
  );
}

function Why({ dish }: { dish: Dish }) {
  return (
    <div className="why">
      <span className="wn">{dish.name}</span>
      <span className={`num wp ${tone(dish.adj)}`}>
        {money(dish.price)} · {pct(dish.adj)}
      </span>
      {dish.reasons.length ? (
        dish.reasons.map((r) => (
          <span key={r.text} className={`ch ${r.kind === 'down' ? 'd' : 'u'}`}>{r.text}</span>
        ))
      ) : (
        <span className="ch">Sin presión, precio de carta</span>
      )}
    </div>
  );
}

function Feed({ orders, now }: { orders: AdminOrder[]; now: number }) {
  if (!orders.length) return <p className="mu sm">Todavía no entró ningún pedido</p>;
  return (
    <div className="feed">
      {orders.slice(0, 9).map((o) => {
        const d = o.price != null && o.base_price ? ((o.price - o.base_price) / o.base_price) * 100 : 0;
        return (
          <div className="tk" key={o.id}>
            <span className="no mono">#{String(o.id).padStart(4, '0')}</span>
            <span className="nm">{o.name}</span>
            <span className="who">{o.who ? `${o.who} · ` : ''}{ago(o.at, now)}</span>
            <span className="pr num">
              {o.price != null ? money(o.price) : '–'}
              <small className={tone(d)}>{Math.abs(d) >= 0.5 ? pct(d) : 'precio de carta'}</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Ranking({
  dishes,
  selected,
  onSelect,
}: {
  dishes: Dish[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  // Render in a stable (id) order and move rows with transforms, so React keeps the DOM and CSS animates
  const rank = useMemo(() => new Map(dishes.map((d, i) => [d.id, i])), [dishes]);
  const stable = useMemo(() => [...dishes].sort((a, b) => a.id.localeCompare(b.id)), [dishes]);
  const max = Math.max(1, ...dishes.map((d) => d.sales_today));

  return (
    <>
      <div className="rh">
        <span />
        <span>Plato</span>
        <span>Vendidos</span>
        <span>Rango permitido</span>
        <span className="r">Precio</span>
        <span className="r">vs carta</span>
      </div>
      <div className="rail" style={{ height: dishes.length * ROW_H }}>
        {stable.map((d) => {
          const r = rank.get(d.id) ?? 0;
          return (
            <div
              key={d.id}
              className={`rw ${d.id === selected ? 'sel' : ''}`}
              style={{ transform: `translateY(${r * ROW_H}px)` }}
              tabIndex={0}
              onClick={() => onSelect(d.id)}
              onKeyDown={(e) => e.key === 'Enter' && onSelect(d.id)}
            >
              <span className="rk num">{r + 1}</span>
              <span className="n">{d.name}</span>
              <span className="sv">
                <span className="num">{d.sales_today}</span>
                <i><b style={{ transform: `scaleX(${d.sales_today / max})` }} /></i>
              </span>
              <span className="band">
                <span className="ax" />
                <span className="lo" style={{ left: `${toX(d.band_low)}%`, width: `${toX(0) - toX(d.band_low)}%` }} />
                <span className="hi" style={{ left: `${toX(0)}%`, width: `${toX(d.band_high) - toX(0)}%` }} />
                <span className="z" style={{ left: `${toX(0)}%` }} />
                <span className="rawk" style={{ left: `${toX(d.raw)}%` }} title={`sin tope ${pct(d.raw)}`} />
                <span className={`mk ${tone(d.adj)}`} style={{ left: `${toX(d.adj)}%` }} />
              </span>
              <span className="p num">{money(d.price)}</span>
              <span className={`c num ${tone(d.adj)}`}>{Math.abs(d.adj) < 0.05 ? '0%' : pct(d.adj)}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

const RESTOCK_SECONDS = 4;

/** Ingredient rows with admin actions: restock (announced countdown) and expiry date. */
function Ingredients({ items }: { items: AdminIngredient[] }) {
  const toasts = useToasts();
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  async function restock(i: AdminIngredient) {
    setBusy((b) => ({ ...b, [i.id]: true }));
    const { error } = await supabase.rpc('announce_restock', { p_ingredient_id: i.id, p_seconds: RESTOCK_SECONDS });
    if (error) {
      setBusy((b) => ({ ...b, [i.id]: false }));
      return toasts.push(`No se pudo restockear ${i.name}: ${error.message}`, 'err');
    }
    toasts.restockCountdown(i.name, RESTOCK_SECONDS);
    setTimeout(async () => {
      const r = await supabase.rpc('admin_restock', { p_ingredient_id: i.id });
      setBusy((b) => ({ ...b, [i.id]: false }));
      if (r.error) toasts.push(`Falló el restock de ${i.name}: ${r.error.message}`, 'err');
    }, RESTOCK_SECONDS * 1000);
  }

  async function setExpiry(i: AdminIngredient, date: string) {
    if (!date) return;
    const { error } = await supabase.rpc('admin_set_expiry', { p_ingredient_id: i.id, p_expires_on: date });
    if (error) toasts.push(`No se pudo cambiar el vencimiento: ${error.message}`, 'err');
    else toasts.push(`${i.name} ahora vence el ${date.split('-').reverse().join('/')}`, 'ok');
  }

  return (
    <div className="ing">
      {items.map((i) => {
        const tag =
          i.days <= 0 ? 'vence hoy' : i.days === 1 ? 'vence mañana' : i.days <= 2 ? `vence en ${i.days} d` : `${i.days} días`;
        return (
          <div className="ir ir-act" key={i.id}>
            <span>{i.name}</span>
            <span className="num i2 sm">{num(Number(i.stock))} {i.unit}</span>
            <span className={`tag ${i.days <= 2 ? 'd' : ''}`}>{tag}</span>
            <input
              type="date"
              className="ir-date"
              aria-label={`Vencimiento de ${i.name}`}
              defaultValue={i.expires_on}
              key={i.expires_on}
              onChange={(e) => setExpiry(i, e.target.value)}
            />
            <button className="ir-btn" disabled={!!busy[i.id]} onClick={() => restock(i)}>
              {busy[i.id] ? 'Restockeando…' : 'Restockear'}
            </button>
          </div>
        );
      })}
    </div>
  );
}

const POLICY_ROWS = [
  ['down_cold', 'Baja máx. si no sale', '−'],
  ['up_cold', 'Suba máx. si no sale', '+'],
  ['down_star', 'Baja máx. si es estrella', '−'],
  ['up_star', 'Suba máx. si es estrella', '+'],
] as const;

type PolicyValues = NonNullable<ReturnType<typeof useAdminSnapshot>['snapshot']>['policy'];
const POLICY_MAX: Record<keyof PolicyValues, number> = { down_cold: 60, down_star: 60, up_cold: 40, up_star: 40 };

/** Pricing policy as sliders. Each change calls admin_set_policy; the DB trigger reprices and every screen updates. */
function Policy({ policy }: { policy: PolicyValues }) {
  const toasts = useToasts();
  const [draft, setDraft] = useState<PolicyValues | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shown = draft ?? policy;

  function change(k: keyof PolicyValues, v: number) {
    const next = { ...shown, [k]: v };
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { error } = await supabase.rpc('admin_set_policy', {
        p_down_cold: next.down_cold, p_down_star: next.down_star, p_up_cold: next.up_cold, p_up_star: next.up_star,
      });
      if (error) toasts.push(`No se pudo cambiar la política: ${error.message}`, 'err');
      // let the broadcast take over once it arrives
      setTimeout(() => setDraft(null), 1500);
    }, 200);
  }

  return (
    <div className="pol">
      <h3>Política de precios</h3>
      {POLICY_ROWS.map(([k, label, sign]) => (
        <label className="pr-row pr-slider" key={k}>
          <span>{label}</span>
          <span className={`num pv ${sign === '−' ? 'd' : 'u'}`}>{sign}{Number(shown[k])}%</span>
          <input
            type="range"
            min={0}
            max={POLICY_MAX[k]}
            step={1}
            value={Number(shown[k])}
            onChange={(e) => change(k, Number(e.target.value))}
            className={sign === '−' ? 'd' : 'u'}
            aria-label={label}
          />
        </label>
      ))}
      <p className="mu xs hint">Cada cambio recalcula todos los precios al instante</p>
    </div>
  );
}
