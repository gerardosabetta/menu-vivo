import { useState } from 'react';
import { supabase } from './lib/supabase';
import { offerOfTheDay, topThree, useMenu } from './lib/useMenu';
import { money, pct } from './lib/format';
import type { Dish } from './lib/types';
import { useAuth } from './lib/useAuth';
import { AccountChip, Login } from './components/Login';

type Feedback = { id: string; ok: boolean; text: string };

export default function Phone() {
  const { snapshot, error } = useMenu();
  const [pending, setPending] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const { session, loading } = useAuth();

  if (loading) return <p className="status">Cargando…</p>;
  if (!session) return <Login mode="phone" />;
  if (error) return <p className="status error">Error: {error}</p>;
  if (!snapshot) return <p className="status">Cargando menú…</p>;

  const top = topThree(snapshot.dishes);
  const offer = offerOfTheDay(snapshot.dishes);

  async function order(d: Dish) {
    setPending(d.id);
    setFeedback(null);
    const { error } = await supabase.rpc('place_order', { p_dish_id: d.id });
    setPending(null);
    if (error) {
      const text = error.message.startsWith('out_of_stock')
        ? 'Sin stock, probá otro plato'
        : error.message.startsWith('login_required')
          ? 'Tu sesión venció, volvé a entrar'
          : 'No se pudo pedir, probá de nuevo';
      setFeedback({ id: d.id, ok: false, text });
    } else {
      setFeedback({ id: d.id, ok: true, text: '¡Pedido recibido!' });
    }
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

      {offer && (
        <section className="offer">
          <span className="offer-tag">Oferta del día</span>
          <div className="offer-body">
            <strong>{offer.name}</strong>
            <span>
              <s>{money(offer.base_price)}</s> {money(offer.price)}{' '}
              <em className="adj down">{pct(offer.adj)}</em>
            </span>
          </div>
        </section>
      )}

      <ol className="menu">
        {snapshot.dishes.map((d, i) => (
          <li key={d.id} className={`dish ${offer?.id === d.id ? 'is-offer' : ''}`}>
            <div className="dish-row">
              <span className="rank">{i + 1}</span>
              <div className="info">
                <h2>
                  {d.name} {top.has(d.id) && <span className="badge">Top {i + 1}</span>}
                </h2>
                <p className="sold">{d.sales_today} vendidos hoy</p>
              </div>
              <div className="prices">
                {d.price !== d.base_price && <s className="base">{money(d.base_price)}</s>}
                <strong className="price">{money(d.price)}</strong>
                <span className={`adj ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}>{pct(d.adj)}</span>
              </div>
            </div>
            <button className="order" disabled={pending !== null} onClick={() => order(d)}>
              {pending === d.id ? 'Pidiendo…' : `Pedir · ${money(d.price)}`}
            </button>
            {feedback?.id === d.id && (
              <p className={`feedback ${feedback.ok ? 'ok' : 'err'}`}>{feedback.text}</p>
            )}
          </li>
        ))}
      </ol>
    </main>
  );
}
