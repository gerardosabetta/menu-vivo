import type { Dish } from '../lib/types';
import { money, pct } from '../lib/format';
import { pressure } from '../lib/scale';
import { useI18n } from '../lib/i18n';

/** Reasons chips + the math line for one dish. */
export function DishDetail({ dish, rank }: { dish: Dish; rank: number }) {
  const { t, reason } = useI18n();
  const s = pressure(dish.adj, dish.band_low, dish.band_high);
  return (
    <section className="detail">
      <header>
        <h3>{dish.name}</h3>
        <span>
          <s>{money(dish.base_price)}</s> <strong>{money(dish.price)}</strong>
        </span>
      </header>
      <ul className="chips">
        {dish.reasons.length === 0 && <li className="chip neutral">{t.noPressure}</li>}
        {dish.reasons.map((r) => (
          <li key={r.text} className={`chip ${r.kind}`}>
            {r.kind === 'down' ? '↓' : '↑'} {reason(r.text)}
          </li>
        ))}
      </ul>
      <p className="math">
        {t.math(rank, dish.popularity.toFixed(2), pct(dish.band_low), pct(dish.band_high),
          `${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(2)}`, pct(dish.raw))}{' '}
        <strong>{t.final(pct(dish.adj))}</strong>
      </p>
    </section>
  );
}
