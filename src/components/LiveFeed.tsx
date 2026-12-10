import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { T } from '../lib/motion';
import type { PublicOrder } from '../lib/types';
import { money, pct } from '../lib/format';
import { useI18n } from '../lib/i18n';

const secondsAgo = (iso: string, now: number) => Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));

/** "Pedidos en vivo" for the projector: newest first, new rows slide in. */
export function LiveFeed({ orders }: { orders: PublicOrder[] }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <section className="feed">
      <h3>
        {t.liveOrders} <span className="feed-dot" />
      </h3>
      {orders.length === 0 && <p className="feed-empty">{t.noOrders}</p>}
      <ol style={{ position: 'relative' }}>
        <AnimatePresence initial={false} mode="popLayout">
        {orders.map((o) => {
          const d = o.price != null && o.base_price ? ((o.price - o.base_price) / o.base_price) * 100 : 0;
          return (
            <motion.li key={o.id} className="feed-row" layout transition={T.move}
              initial={{ opacity: 0, y: -12, backgroundColor: 'rgba(194, 65, 12, .12)' }}
              animate={{ opacity: 1, y: 0, backgroundColor: 'rgba(0, 0, 0, 0)' }}
              exit={{ opacity: 0 }}>
              <span className="feed-no">#{o.id}</span>
              <span className="feed-name">
                {o.name}
                {o.who && <span className={`feed-who ${o.who.startsWith('sim-') ? 'sim' : o.who.startsWith('anon-') ? 'anon' : 'real'}`}>{o.who}</span>}
              </span>
              <span className="feed-price">
                {o.price != null ? money(o.price) : '–'}
                {Math.abs(d) >= 0.5 && <small className={d < 0 ? 'down' : 'up'}>{pct(d)}</small>}
              </span>
              <span className="feed-ago">{t.ago(secondsAgo(o.at, now))}</span>
            </motion.li>
          );
        })}
        </AnimatePresence>
      </ol>
    </section>
  );
}
