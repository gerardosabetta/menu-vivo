import { useState } from 'react';
import { supabase } from './lib/supabase';
import { offerOfTheDay, topThree, useMenu } from './lib/useMenu';
import { money, pct } from './lib/format';
import type { Dish } from './lib/types';
import { useAuth } from './lib/useAuth';
import { AccountChip, Login } from './components/Login';
import { useToasts } from './components/Toasts';

export default function Phone() {
  const toasts = useToasts();
  const { snapshot, error } = useMenu((n) => toasts.restockCountdown(n.name, n.seconds));
  // Orders in flight per dish. Buttons never block: you can keep tapping while orders resolve.
  const [inFlight, setInFlight] = useState<Record<string, number>>({});
  const { session, loading } = useAuth();

  if (loading) return <p className="status">Cargando…</p>;
  if (!session) return <Login mode="phone" />;
  if (error) return <p className="status error">Error: {error}</p>;
  if (!snapshot) return <p className="status">Cargando menú…</p>;

  const top = topThree(snapshot.dishes);
  const offer = offerOfTheDay(snapshot.dishes);

  const bump = (id: string, by: number) => setInFlight((m) => ({ ...m, [id]: Math.max(0, (m[id] ?? 0) + by) }));

  async function order(d: Dish) {
    bump(d.id, 1);
    const { error } = await supabase.rpc('place_order', { p_dish_id: d.id });
    bump(d.id, -1);
    if (!error) return toasts.push(`Pedido: ${d.name} · ${money(d.price)}`, 'ok');
    const out = error.message.match(/^out_of_stock: (.+)$/);
    if (out) toasts.push(`Sin stock de ${out[1].toLowerCase()}: ${d.name} no disponible`, 'err', 5000);
    else if (error.message.startsWith('login_required')) toasts.push('Tu sesión venció, volvé a entrar', 'err');
    else toasts.push(`No se pudo pedir ${d.name}, probá de nuevo`, 'err');
  }

  return (
    <main className="phone">
      <header>
        <div className="phone-top">
          <h1>Menú Vivo</h1>
          <AccountChip />
        </div>
        <p className="sub">Los precios se ajustan solos según stock, vencimientos y lo que más se pide.</p>
      </header>

      <section className={`offer ${offer ? '' : 'empty'}`} aria-hidden={!offer}>
        <span className="offer-tag">Oferta del día</span>
        <div className="offer-body">
          <strong>{offer?.name ?? '—'}</strong>
          {offer && (
            <span>
              <s>{money(offer.base_price)}</s> {money(offer.price)} <em className="adj down">{pct(offer.adj)}</em>
            </span>
          )}
        </div>
      </section>

      <ol className="menu">
        {snapshot.dishes.map((d, i) => {
          const soldOut = d.available === false;
          const n = inFlight[d.id] ?? 0;
          return (
            <li key={d.id} className={`dish ${offer?.id === d.id ? 'is-offer' : ''} ${soldOut ? 'sold-out' : ''}`}>
              <div className="dish-row">
                <span className="rank">{i + 1}</span>
                <div className="info">
                  <h2>
                    {d.name} {top.has(d.id) && <span className="badge">Top {i + 1}</span>}
                  </h2>
                  <p className="sold">{d.sales_today} vendidos hoy</p>
                </div>
                <div className="prices">
                  <s className="base" style={{ visibility: d.price !== d.base_price ? 'visible' : 'hidden' }}>
                    {money(d.base_price)}
                  </s>
                  <strong className="price">{money(d.price)}</strong>
                  <span className={`adj ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}>{pct(d.adj)}</span>
                </div>
              </div>
              <button className="order" disabled={soldOut} onClick={() => order(d)}>
                <span>{soldOut ? 'Sin stock' : `Pedir · ${money(d.price)}`}</span>
                <span className="inflight" style={{ visibility: n > 0 ? 'visible' : 'hidden' }}>
                  {n > 1 ? `×${n}` : '…'}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
