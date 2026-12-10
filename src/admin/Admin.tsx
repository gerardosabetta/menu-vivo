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
import { LangSwitch, useI18n } from '../lib/i18n';

const ROW_H = 44;
const toX = (v: number) => ((v - AXIS_MIN) / AXIS_SPAN) * 100;
const pct = (a: number) =>
  `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a).toFixed(1).replace('.', ',')}%`;
const tone = (a: number) => (a < -0.5 ? 'd' : a > 0.5 ? 'u' : '');
const num = (n: number) => (+n.toFixed(1)).toLocaleString('es-AR');
const secondsAgo = (iso: string, now: number) => Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));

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
  const { t } = useI18n();

  const dishes = snapshot?.dishes ?? [];
  const offer = offerOfTheDay(dishes);
  const selId = selected ?? offer?.id ?? dishes[0]?.id ?? null;
  const sel = dishes.find((d) => d.id === selId) ?? null;

  return (
    <div className="adm">
      <header className="adm-bar">
        <div className="in">
          <div className="logo"><i /><span>{t.brand}</span></div>
          <nav className="seg" aria-label={t.views}>
            <a href="/admin" className="on">{t.backoffice}</a>
            <a href="/">{t.client}</a>
            <a href="/screen">{t.screen}</a>
          </nav>
          <LangSwitch />
          <AccountChip />
          <div className="live">
            <span className={`dot ${live ? '' : 'off'}`} />
            <span className="t">
              {live ? t.live : t.reconnecting}
              {receivedAt > 0 && t.updated(t.ago(secondsAgo(new Date(receivedAt).toISOString(), now)))}
            </span>
          </div>
        </div>
      </header>

      <main className="bo">
        <div className="ph">
          <div>
            <h1>{t.todayService}</h1>
            <p>{t.todaySub}</p>
          </div>
        </div>

        {error && <p className="err">{t.loadFailed(error)}</p>}
        {!snapshot && !error && <p className="mu">{t.loading}</p>}

        {snapshot && (
          <>
            <Stats snapshot={snapshot} dishes={dishes} offer={offer} />

            <div className="grid">
              <section className="pn">
                <div className="hd">
                  <h2>{t.priceCone}</h2>
                  <span className="mu sm">{t.priceConeSub}</span>
                </div>
                <Cone policy={snapshot.policy} dishes={dishes} selected={selId} onSelect={setSelected} />
                {sel && <Why dish={sel} />}
              </section>

              <section className="pn">
                <div className="hd">
                  <h2>{t.liveOrders}</h2>
                  {snapshot.orders.recent[0] && (
                    <span className="mu num xs">{t.lastOrder(String(snapshot.orders.recent[0].id).padStart(4, '0'))}</span>
                  )}
                </div>
                <Feed orders={snapshot.orders.recent} now={now} />
              </section>
            </div>

            <div className="two">
              <section className="pn">
                <div className="hd">
                  <h2>{t.salesRanking}</h2>
                  <span className="mu sm">{t.salesRankingSub}</span>
                </div>
                <Ranking dishes={dishes} selected={selId} onSelect={setSelected} />
              </section>

              <section className="pn">
                <div className="hd">
                  <h2>{t.ingredients}</h2>
                  <span className="mu sm">{t.stockExpiry}</span>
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
  const { t, ing } = useI18n();
  const { count, revenue, revenue_base } = snapshot.orders;
  const delta = revenue_base ? ((revenue - revenue_base) / revenue_base) * 100 : 0;
  const expiring = snapshot.ingredients.filter((i) => i.days <= 2 && i.unit === 'kg');
  const kg = expiring.reduce((a, i) => a + Number(i.stock), 0);
  const offers = dishes.filter((d) => d.adj <= -3).length;

  return (
    <div className="stats">
      <div className="st">
        <span>{t.stOrders}</span>
        <b className="num">{count.toLocaleString('es-AR')}</b>
        <small>{t.stSinceReset}</small>
      </div>
      <div className="st">
        <span>{t.stRevenue}</span>
        <b className="num">{money(revenue)}</b>
        <small className={tone(delta)}>
          {revenue_base ? t.stVsMenu(pct(delta)) : t.stNoOrders}
        </small>
      </div>
      <div className="st">
        <span>{t.stExpiring}</span>
        <b className="num">{num(kg)} kg</b>
        <small>{expiring.map((i) => ing(i.name).toLowerCase()).join(', ') || t.nothingExpiring}</small>
      </div>
      <div className="st">
        <span>{t.stOffers}</span>
        <b className="num">{offers}</b>
        <small className={offer ? 'd' : ''}>
          {offer ? t.stOfferOfDay(offer.name, pct(offer.adj)) : t.stNoOffer}
        </small>
      </div>
    </div>
  );
}

function Why({ dish }: { dish: Dish }) {
  const { t, reason } = useI18n();
  return (
    <div className="why">
      <span className="wn">{dish.name}</span>
      <span className={`num wp ${tone(dish.adj)}`}>
        {money(dish.price)} · {pct(dish.adj)}
      </span>
      {dish.reasons.length ? (
        dish.reasons.map((r) => (
          <span key={r.text} className={`ch ${r.kind === 'down' ? 'd' : 'u'}`}>{reason(r.text)}</span>
        ))
      ) : (
        <span className="ch">{t.noPressureMenu}</span>
      )}
    </div>
  );
}

function Feed({ orders, now }: { orders: AdminOrder[]; now: number }) {
  const { t } = useI18n();
  if (!orders.length) return <p className="mu sm">{t.noOrders}</p>;
  return (
    <div className="feed">
      {orders.slice(0, 9).map((o) => {
        const d = o.price != null && o.base_price ? ((o.price - o.base_price) / o.base_price) * 100 : 0;
        return (
          <div className="tk" key={o.id}>
            <span className="no mono">#{String(o.id).padStart(4, '0')}</span>
            <span className="nm">{o.name}</span>
            <span className="who">{o.who ? `${o.who} · ` : ''}{t.ago(secondsAgo(o.at, now))}</span>
            <span className="pr num">
              {o.price != null ? money(o.price) : '–'}
              <small className={tone(d)}>{Math.abs(d) >= 0.5 ? pct(d) : t.menuPrice}</small>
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
  const { t } = useI18n();
  // Render in a stable (id) order and move rows with transforms, so React keeps the DOM and CSS animates
  const rank = useMemo(() => new Map(dishes.map((d, i) => [d.id, i])), [dishes]);
  const stable = useMemo(() => [...dishes].sort((a, b) => a.id.localeCompare(b.id)), [dishes]);
  const max = Math.max(1, ...dishes.map((d) => d.sales_today));

  return (
    <>
      <div className="rh">
        <span />
        <span>{t.colDish}</span>
        <span>{t.colSold}</span>
        <span>{t.colRange}</span>
        <span className="r">{t.colPrice}</span>
        <span className="r">{t.colVsMenu}</span>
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
                <span className="rawk" style={{ left: `${toX(d.raw)}%` }} title={t.uncapped(pct(d.raw))} />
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
  const { t, ing } = useI18n();
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  async function restock(i: AdminIngredient) {
    setBusy((b) => ({ ...b, [i.id]: true }));
    const { error } = await supabase.rpc('announce_restock', { p_ingredient_id: i.id, p_seconds: RESTOCK_SECONDS });
    if (error) {
      setBusy((b) => ({ ...b, [i.id]: false }));
      return toasts.push(t.restockFailed(ing(i.name), error.message), 'err');
    }
    toasts.restockCountdown(ing(i.name), RESTOCK_SECONDS);
    setTimeout(async () => {
      const r = await supabase.rpc('admin_restock', { p_ingredient_id: i.id });
      setBusy((b) => ({ ...b, [i.id]: false }));
      if (r.error) toasts.push(t.restockFailed2(ing(i.name), r.error.message), 'err');
    }, RESTOCK_SECONDS * 1000);
  }

  async function setExpiry(i: AdminIngredient, date: string) {
    if (!date) return;
    const { error } = await supabase.rpc('admin_set_expiry', { p_ingredient_id: i.id, p_expires_on: date });
    if (error) toasts.push(t.expiryFailed(error.message), 'err');
    else toasts.push(t.expiryChanged(ing(i.name), date.split('-').reverse().join('/')), 'ok');
  }

  return (
    <div className="ing">
      {items.map((i) => {
        const tag =
          t.expiryShort(i.days);
        return (
          <div className="ir ir-act" key={i.id}>
            <span>{ing(i.name)}</span>
            <span className="num i2 sm">{num(Number(i.stock))} {i.unit}</span>
            <span className={`tag ${i.days <= 2 ? 'd' : ''}`}>{tag}</span>
            <input
              type="date"
              className="ir-date"
              aria-label={t.expiryOf(ing(i.name))}
              defaultValue={i.expires_on}
              key={i.expires_on}
              onChange={(e) => setExpiry(i, e.target.value)}
            />
            <button className="ir-btn" disabled={!!busy[i.id]} onClick={() => restock(i)}>
              {busy[i.id] ? t.restockingBtn : t.restock}
            </button>
          </div>
        );
      })}
    </div>
  );
}

const POLICY_ROWS = [
  ['down_cold', 'pDownCold', '−'],
  ['up_cold', 'pUpCold', '+'],
  ['down_star', 'pDownStar', '−'],
  ['up_star', 'pUpStar', '+'],
] as const;

type PolicyValues = NonNullable<ReturnType<typeof useAdminSnapshot>['snapshot']>['policy'];
const POLICY_MAX: Record<keyof PolicyValues, number> = { down_cold: 60, down_star: 60, up_cold: 40, up_star: 40 };

/** Pricing policy as sliders. Each change calls admin_set_policy; the DB trigger reprices and every screen updates. */
function Policy({ policy }: { policy: PolicyValues }) {
  const toasts = useToasts();
  const { t } = useI18n();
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
      if (error) toasts.push(t.policyFailed(error.message), 'err');
      // let the broadcast take over once it arrives
      setTimeout(() => setDraft(null), 1500);
    }, 200);
  }

  return (
    <div className="pol">
      <h3>{t.policy}</h3>
      {POLICY_ROWS.map(([k, label, sign]) => (
        <label className="pr-row pr-slider" key={k}>
          <span>{t[label]}</span>
          <span className={`num pv ${sign === '−' ? 'd' : 'u'}`}>{sign}{Number(shown[k])}%</span>
          <input
            type="range"
            min={0}
            max={POLICY_MAX[k]}
            step={1}
            value={Number(shown[k])}
            onChange={(e) => change(k, Number(e.target.value))}
            className={sign === '−' ? 'd' : 'u'}
            aria-label={t[label]}
          />
        </label>
      ))}
      <p className="mu xs hint">{t.policyHint}</p>
    </div>
  );
}
