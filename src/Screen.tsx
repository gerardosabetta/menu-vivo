import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimate } from 'motion/react';
import { EASE, T, Tween } from './lib/motion';
import QRCode from 'qrcode';
import { offerOfTheDay, useMenu } from './lib/useMenu';
import { money, pct } from './lib/format';
import { BandBar } from './components/BandBar';
import { Cone } from './components/Cone';
import { DishDetail } from './components/DishDetail';
import { useToasts } from './components/Toasts';
import { LiveFeed } from './components/LiveFeed';
import { IngredientsPanel } from './components/IngredientsPanel';
import { PriceCandles } from './components/PriceCandles';
import { LangSwitch, useI18n } from './lib/i18n';

const PHONE_URL = window.location.origin + '/';

/** Price that tweens to its new value; the cell flashes once (blue up, brick down) when it changes. */
function PriceCell({ price, base }: { price: number; base: number }) {
  const [scope, animateCell] = useAnimate();
  const prev = useRef(price);
  useEffect(() => {
    if (prev.current === price) return;
    const tint = price > prev.current ? 'rgba(47, 85, 200, .16)' : 'rgba(194, 65, 12, .16)';
    prev.current = price;
    animateCell(scope.current, { backgroundColor: [tint, 'rgba(0, 0, 0, 0)'] }, { duration: 1.2, ease: EASE });
  }, [price, animateCell, scope]);
  return (
    <span ref={scope} className="num price">
      <s style={{ visibility: price !== base ? 'visible' : 'hidden' }}>{money(base)}</s>
      <Tween value={price} format={(v) => money(Math.round(v / 50) * 50)} />
    </span>
  );
}

const pop = {
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.9 },
  transition: T.move,
};

export default function Screen() {
  const toasts = useToasts();
  const { t, ing } = useI18n();
  const { snapshot, error, live } = useMenu((n) => toasts.restockCountdown(ing(n.name), n.seconds));
  const [qr, setQr] = useState<string>('');
  const [selected, setSelected] = useState<string | null>(null);
  const dishes = snapshot?.dishes ?? [];

  useEffect(() => {
    QRCode.toDataURL(PHONE_URL, { margin: 1, width: 360 }).then(setQr);
  }, []);

  if (error) return <p className="status error">{t.error(error)}</p>;
  if (!snapshot) return <p className="status">{t.loading}</p>;

  const offer = offerOfTheDay(dishes);
  const selId = selected ?? offer?.id ?? dishes[0]?.id ?? null;
  const selIndex = dishes.findIndex((d) => d.id === selId);

  return (
    <main className="screen">
      <header className="screen-head">
        <div>
          <h1>{t.brand}</h1>
          <p className="sub">
            {t.screenSub}{' '}
            <span className={`live ${live ? 'on' : ''}`}>{live ? t.live : t.connecting}</span>
          </p>
        </div>
        <div className="head-right">
        <LangSwitch />
        <div className="qr">
          {qr && <img src={qr} alt={`QR a ${PHONE_URL}`} />}
          <span>{t.scanToOrder}</span>
          <code>{PHONE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}</code>
        </div>
        </div>
      </header>

      <motion.div className="screen-body" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={T.move}>
        <div className="main-col">
        <ol className="ranking">
          <li className="rank-row rank-head" aria-hidden>
            <span>#</span>
            <span>{t.colDish}</span>
            <span className="num">{t.colSold}</span>
            <span className="num">{t.colPrice}</span>
            <span className="num">{t.colAdj}</span>
            <span className="band-head">
              <span>−45%</span>
              <span>0</span>
              <span>+25%</span>
            </span>
          </li>
          {dishes.map((d, i) => (
            <motion.li key={d.id} layout="position" transition={T.move} onClick={() => setSelected(d.id)}
              className={`rank-row ${d.available === false ? 'sold-out' : ''} ${offer?.id === d.id ? 'is-offer' : ''} ${selId === d.id ? 'is-sel' : ''}`}>
              <span className="pos">{i + 1}</span>
              <span className="name">
                {d.name}
                <AnimatePresence initial={false}>
                  {offer?.id === d.id && <motion.span key="offer" className="badge offer-badge" {...pop}>{t.offer}</motion.span>}
                  {d.available === false && <motion.span key="out" className="badge soldout-badge" {...pop}>{t.soldOut}</motion.span>}
                </AnimatePresence>
              </span>
              <span className="num"><Tween value={d.sales_today} format={(v) => String(Math.round(v))} /></span>
              <PriceCell price={d.price} base={d.base_price} />
              <span className={`num adj ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}>
                <Tween value={d.adj} format={pct} />
              </span>
              <BandBar low={d.band_low} high={d.band_high} raw={d.raw} adj={d.adj} />
            </motion.li>
          ))}
        </ol>
        <IngredientsPanel items={snapshot.ingredients ?? []} />
        </div>

        <aside className="side">
          <LiveFeed orders={snapshot.recent ?? []} />
          <Cone policy={snapshot.policy} dishes={dishes} selected={selId} onSelect={setSelected} />
          <AnimatePresence mode="wait" initial={false}>
            {selIndex >= 0 && (
              <motion.div key={selId} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={T.move}>
                <DishDetail dish={dishes[selIndex]} rank={selIndex + 1} />
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence mode="wait" initial={false}>
            {selIndex >= 0 && (
              <motion.div key={`c-${selId}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={T.move}>
                <PriceCandles dish={dishes[selIndex]} tick={snapshot.at} />
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      </motion.div>
    </main>
  );
}
