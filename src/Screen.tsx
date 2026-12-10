import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { offerOfTheDay, useMenu } from './lib/useMenu';
import { useFlip } from './lib/useFlip';
import { money, pct } from './lib/format';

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
  const { snapshot, error, live } = useMenu();
  const [qr, setQr] = useState<string>('');
  const dishes = snapshot?.dishes ?? [];
  const flip = useFlip(dishes.map((d) => d.id).join(','));
  const flash = usePriceFlash(Object.fromEntries(dishes.map((d) => [d.id, d.price])));

  useEffect(() => {
    QRCode.toDataURL(PHONE_URL, { margin: 1, width: 360 }).then(setQr);
  }, []);

  if (error) return <p className="status error">Error: {error}</p>;
  if (!snapshot) return <p className="status">Cargando…</p>;

  const offer = offerOfTheDay(dishes);

  return (
    <main className="screen">
      <header className="screen-head">
        <div>
          <h1>Menú Vivo</h1>
          <p className="sub">
            Precios que se ajustan solos: stock, vencimientos y popularidad.{' '}
            <span className={`live ${live ? 'on' : ''}`}>{live ? '● en vivo' : '○ conectando'}</span>
          </p>
        </div>
        <div className="qr">
          {qr && <img src={qr} alt={`QR a ${PHONE_URL}`} />}
          <span>Escaneá y pedí</span>
          <code>{PHONE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}</code>
        </div>
      </header>

      <ol className="ranking">
        <li className="rank-row rank-head" aria-hidden>
          <span>#</span>
          <span>Plato</span>
          <span className="num">Vendidos</span>
          <span className="num">Base</span>
          <span className="num">Precio</span>
          <span className="num">Ajuste</span>
        </li>
        {dishes.map((d, i) => (
          <li key={d.id} ref={flip(d.id)} className={`rank-row ${offer?.id === d.id ? 'is-offer' : ''}`}>
            <span className="pos">{i + 1}</span>
            <span className="name">
              {d.name}
              {offer?.id === d.id && <span className="badge offer-badge">Oferta del día</span>}
            </span>
            <span className="num">{d.sales_today}</span>
            <span className="num muted">{money(d.base_price)}</span>
            <span className={`num price ${flash[d.id] ? `flash-${flash[d.id]}` : ''}`}>{money(d.price)}</span>
            <span className={`num adj ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}>{pct(d.adj)}</span>
          </li>
        ))}
      </ol>
    </main>
  );
}
