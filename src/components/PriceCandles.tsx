import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type CandlestickData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { supabase } from '../lib/supabase';
import { money } from '../lib/format';
import type { Dish } from '../lib/types';
import { useI18n } from '../lib/i18n';

type Row = { t: string; open: number; high: number; low: number; close: number };
type Tip = { x: number; y: number; time: number; o: number; h: number; l: number; c: number };

const PERIODS = [15, 30, 60] as const;
const COUNT = 40;
const UP = '#16a34a';
const DOWN = '#dc2626';
const FLAT = '#a3a3a3';

const clock = (sec: number) =>
  new Date(sec * 1000).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

/**
 * Japanese candlesticks for the selected dish (TradingView lightweight-charts).
 * OHLC buckets come from public.price_candles() in Postgres; hover shows a tooltip with the candle's values.
 */
export function PriceCandles({ dish, tick }: { dish: Dish; tick: string }) {
  const { t } = useI18n();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(15);
  const [last, setLast] = useState<number | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const baseLine = useRef<IPriceLine | null>(null);

  // Create the chart once; destroy on unmount
  useEffect(() => {
    if (!box.current) return;
    const c = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#ffffff' },
        textColor: '#737373',
        fontFamily: "'Geist Mono', ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(23, 23, 23, .05)' },
        horzLines: { color: 'rgba(23, 23, 23, .05)' },
      },
      rightPriceScale: { borderColor: 'rgba(23, 23, 23, .08)', scaleMargins: { top: 0.15, bottom: 0.15 } },
      timeScale: {
        borderColor: 'rgba(23, 23, 23, .08)',
        timeVisible: true,
        secondsVisible: true,
        rightOffset: 2,
        tickMarkFormatter: (t: Time) => clock(t as number),
      },
      localization: { priceFormatter: (p: number) => money(p), timeFormatter: (t: Time) => clock(t as number) },
      crosshair: { mode: CrosshairMode.Normal },
      handleScroll: false,
      handleScale: false,
    });
    const s = c.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
      borderVisible: false,
      priceFormat: { type: 'price', precision: 0, minMove: 50 },
      priceLineVisible: true,
      lastValueVisible: true,
    });
    c.subscribeCrosshairMove((param) => {
      const d = param.time !== undefined ? (param.seriesData.get(s) as CandlestickData | undefined) : undefined;
      if (!d || !param.point) return setTip(null);
      setTip({ x: param.point.x, y: param.point.y, time: param.time as number, o: d.open, h: d.high, l: d.low, c: d.close });
    });
    chart.current = c;
    series.current = s;
    return () => {
      c.remove();
      chart.current = null;
      series.current = null;
      baseLine.current = null;
    };
  }, []);

  // Base price as a dashed reference line
  useEffect(() => {
    const s = series.current;
    if (!s) return;
    if (baseLine.current) s.removePriceLine(baseLine.current);
    baseLine.current = s.createPriceLine({
      price: dish.base_price,
      color: '#737373',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: t.base,
    });
  }, [dish.base_price, t]);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('price_candles', { p_dish_id: dish.id, p_seconds: period, p_count: COUNT });
    if (!data || !series.current) return;
    const rows = (data as Row[]).map((r) => ({
      time: Math.floor(new Date(r.t).getTime() / 1000) as UTCTimestamp,
      open: r.open,
      high: r.high,
      low: r.low,
      close: r.close,
      // unchanged candles in grey, like a flat session
      ...(r.open === r.close ? { color: FLAT, wickColor: FLAT } : {}),
    }));
    series.current.setData(rows);
    chart.current?.timeScale().fitContent();
    setLast(rows.length ? rows[rows.length - 1].close : null);
  }, [dish.id, period]);

  // Refresh on every snapshot (prices moved) and every new bucket (time moved)
  useEffect(() => {
    load();
  }, [load, tick]);
  useEffect(() => {
    const id = setInterval(load, period * 1000);
    return () => clearInterval(id);
  }, [load, period]);

  const change = tip ? ((tip.c - tip.o) / tip.o) * 100 : 0;
  const tipLeft = tip && box.current ? Math.min(tip.x + 12, box.current.clientWidth - 172) : 0;

  return (
    <section className="candles">
      <header>
        <h3>
          {t.priceOf(dish.name)}
          {last !== null && <span className="num candles-last">{money(last)}</span>}
        </h3>
        <div className="seg" role="group" aria-label={t.periodAria}>
          {PERIODS.map((p) => (
            <button key={p} className={p === period ? 'on' : ''} onClick={() => setPeriod(p)}>
              {p}s
            </button>
          ))}
        </div>
      </header>
      <div className="candles-box" ref={box} onMouseLeave={() => setTip(null)}>
        {tip && (
          <div className="candles-tip" style={{ left: tipLeft, top: Math.max(8, tip.y - 96) }}>
            <span className="candles-tip-time">{clock(tip.time)} · {period}s</span>
            <dl>
              <dt>{t.open}</dt><dd>{money(tip.o)}</dd>
              <dt>{t.high}</dt><dd>{money(tip.h)}</dd>
              <dt>{t.low}</dt><dd>{money(tip.l)}</dd>
              <dt>{t.close}</dt><dd>{money(tip.c)}</dd>
            </dl>
            <span className={`candles-tip-chg ${change > 0 ? 'up' : change < 0 ? 'down' : ''}`}>
              {change > 0 ? '+' : change < 0 ? '−' : ''}{Math.abs(change).toFixed(2)}%
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
