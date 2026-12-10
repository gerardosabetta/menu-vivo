import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { supabase } from '../lib/supabase';
import { money } from '../lib/format';
import { T } from '../lib/motion';
import type { Dish } from '../lib/types';

type Candle = { t: string; open: number; high: number; low: number; close: number };

const PERIODS = [3, 5, 10] as const;
const COUNT = 40;
const W = 640;
const H = 220;
const M = { l: 64, r: 12, t: 12, b: 28 };

/**
 * Price candles for the selected dish, built by public.price_candles() in Postgres.
 * Behind the candles: the dish's allowed band (base × (1 + band%)) and its base price (dashed).
 */
export function PriceCandles({ dish, tick }: { dish: Dish; tick: string }) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(5);
  const [candles, setCandles] = useState<Candle[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('price_candles', { p_dish_id: dish.id, p_seconds: period, p_count: COUNT });
    if (data) setCandles(data as Candle[]);
  }, [dish.id, period]);

  // Refresh on every snapshot (prices moved) and on each new bucket (time moved)
  useEffect(() => {
    load();
  }, [load, tick]);
  useEffect(() => {
    const id = setInterval(load, period * 1000);
    return () => clearInterval(id);
  }, [load, period]);

  const bandLow = Math.round(dish.base_price * (1 + dish.band_low / 100));
  const bandHigh = Math.round(dish.base_price * (1 + dish.band_high / 100));
  const values = candles.flatMap((c) => [c.high, c.low]).concat(bandLow, bandHigh, dish.base_price);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max(50, (hi - lo) * 0.08);
  const y = (v: number) => M.t + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - M.t - M.b);
  const slot = (W - M.l - M.r) / COUNT;
  const x = (i: number) => M.l + i * slot + slot / 2;
  const bodyW = Math.max(3, slot * 0.6);
  const ticks = [hi, (hi + lo) / 2, lo].map((v) => Math.round(v / 50) * 50);
  const last = candles[candles.length - 1];

  return (
    <section className="candles">
      <header>
        <h3>
          Precio de {dish.name}
          {last && <span className="num candles-last">{money(last.close)}</span>}
        </h3>
        <div className="seg" role="group" aria-label="Período de cada vela">
          {PERIODS.map((p) => (
            <button key={p} className={p === period ? 'on' : ''} onClick={() => setPeriod(p)}>
              {p}s
            </button>
          ))}
        </div>
      </header>
      <svg viewBox={`0 0 ${W} ${H}`} className="candles-svg" role="img"
        aria-label={`Velas de precio de ${dish.name}, ${period} segundos cada una`}>
        {/* allowed band and base price */}
        <motion.rect initial={false} animate={{ y: y(bandHigh), height: Math.max(0, y(bandLow) - y(bandHigh)) }}
          transition={T.value} x={M.l} width={W - M.l - M.r} className="candles-band" />
        <motion.line initial={false} animate={{ y1: y(dish.base_price), y2: y(dish.base_price) }} transition={T.value}
          x1={M.l} x2={W - M.r} className="candles-base" />
        <motion.text initial={false} animate={{ y: y(dish.base_price) - 4 }} transition={T.value}
          x={W - M.r} textAnchor="end" className="candles-axis">base</motion.text>
        {ticks.map((v, i) => (
          <motion.text key={i} initial={false} animate={{ y: y(v) + 4 }} transition={T.value}
            x={M.l - 8} textAnchor="end" className="candles-axis">{money(v)}</motion.text>
        ))}

        {candles.map((c, i) => {
          const dir = c.close > c.open ? 'up' : c.close < c.open ? 'down' : 'flat';
          const top = y(Math.max(c.open, c.close));
          const bottom = y(Math.min(c.open, c.close));
          return (
            <motion.g key={c.t} className={`candle ${dir}`} initial={false} animate={{ x: x(i) }} transition={T.move}>
              <motion.line initial={false} animate={{ y1: y(c.high), y2: y(c.low) }} transition={T.move} x1={0} x2={0} />
              <motion.rect initial={false} animate={{ y: top, height: Math.max(1.5, bottom - top) }} transition={T.move}
                x={-bodyW / 2} width={bodyW} rx={1} />
            </motion.g>
          );
        })}

        {candles.length > 0 && [0, Math.floor(COUNT / 2), COUNT - 1].map((i) => candles[i] && (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="candles-axis">
            {new Date(candles[i].t).toLocaleTimeString('es-AR', { minute: '2-digit', second: '2-digit' })}
          </text>
        ))}
      </svg>
    </section>
  );
}
