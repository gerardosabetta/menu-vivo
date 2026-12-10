import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { offerOfTheDay, useMenu } from './lib/useMenu';
import { useFlip } from './lib/useFlip';
import { money, pct } from './lib/format';
import { BandBar } from './components/BandBar';
import { Cone } from './components/Cone';
import { DishDetail } from './components/DishDetail';
import { useToasts } from './components/Toasts';
import { LiveFeed } from './components/LiveFeed';
import { IngredientsPanel } from './components/IngredientsPanel';

const PHONE_URL = window.location.origin + '/';

/** Remembers each dish's previous price so the cell can flash on change. */
function usePriceFlash(prices: Record<string, number>) {
  const prev = useRef<Record<string, number>>({});
  const [flash, setFlash] = useState<Record<string, 'up' | 'down'>>({});
  const key = JSON.stringify(prices);

  useEffect(() => {
    const changed: Record<string, 'up' | 'down'> = {};
    for (const [id, p] of Object.entries(prices)) {
      const old = prev.current[id];
      if (old !== undefined && old !== p) changed[id] = p > old ? 'up' : 'down';
    }
    prev.current = prices;
    if (Object.keys(changed).length === 0) return;
    setFlash(changed);
    const t = setTimeout(() => setFlash({}), 1200);
    return () => clearTimeout(t);
  }, [key]);

  return flash;
}

export default function Screen() {
  const toasts = useToasts();
  const { snapshot, error, live } = useMenu((n) => toasts.restockCountdown(n.name, n.seconds));
  const [qr, setQr] = useState<string>('');
  const [selected, setSelected] = useState<string | null>(null);
  const dishes = snapshot?.dishes ?? [];
  const flip = useFlip(dishes.map((d) => d.id).join(','));
  const flash = usePriceFlash(Object.fromEntries(dishes.map((d) => [d.id, d.price])));

  useEffect(() => {
    QRCode.toDataURL(PHONE_URL, { margin: 1, width: 360 }).then(setQr);
  }, []);

  if (error) return <p className="status error">Error: {error}</p>;
  if (!snapshot) return <p className="status">Cargando…</p>;

  const offer = offerOfTheDay(dishes);
  const selId = selected ?? offer?.id ?? dishes[0]?.id ?? null;
  const selIndex = dishes.findIndex((d) => d.id === selId);

  return (
    <main className="screen">
      <header className="screen-head">
        <div>
          <h1>Menú Vivo</h1>
          <p className="sub">
            Los platos populares casi no se mueven; los que no se venden bajan fuerte.{' '}
            <span className={`live ${live ? 'on' : ''}`}>{live ? '● en vivo' : '○ conectando'}</span>
          </p>
        </div>
        <div className="qr">
          {qr && <img src={qr} alt={`QR a ${PHONE_URL}`} />}
          <span>Escaneá y pedí</span>
          <code>{PHONE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}</code>
        </div>
      </header>

      <div className="screen-body">
        <div className="main-col">
        <ol className="ranking">
          <li className="rank-row rank-head" aria-hidden>
            <span>#</span>
            <span>Plato</span>
            <span className="num">Vendidos</span>
            <span className="num">Precio</span>
            <span className="num">Ajuste</span>
            <span className="band-head">
              <span>−45%</span>
              <span>0</span>
              <span>+25%</span>
            </span>
          </li>
          {dishes.map((d, i) => (
            <li key={d.id} ref={flip(d.id)} onClick={() => setSelected(d.id)}
              className={`rank-row ${d.available === false ? 'sold-out' : ''} ${offer?.id === d.id ? 'is-offer' : ''} ${selId === d.id ? 'is-sel' : ''}`}>
              <span className="pos">{i + 1}</span>
              <span className="name">
                {d.name}
                {offer?.id === d.id && <span className="badge offer-badge">Oferta</span>}
              {d.available === false && <span className="badge soldout-badge">Sin stock</span>}
              </span>
              <span className="num">{d.sales_today}</span>
              <span className={`num price ${flash[d.id] ? `flash-${flash[d.id]}` : ''}`}>
                {d.price !== d.base_price && <s>{money(d.base_price)}</s>}
                {money(d.price)}
              </span>
              <span className={`num adj ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}>{pct(d.adj)}</span>
              <BandBar low={d.band_low} high={d.band_high} raw={d.raw} adj={d.adj} />
            </li>
          ))}
        </ol>
        <IngredientsPanel items={snapshot.ingredients ?? []} />
        </div>

        <aside className="side">
          <LiveFeed orders={snapshot.recent ?? []} />
          <Cone policy={snapshot.policy} dishes={dishes} selected={selId} onSelect={setSelected} />
          {selIndex >= 0 && <DishDetail dish={dishes[selIndex]} rank={selIndex + 1} />}
        </aside>
      </div>
    </main>
  );
}
