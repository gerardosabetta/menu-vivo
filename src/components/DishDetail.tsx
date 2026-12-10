import type { Dish } from '../lib/types';
import { money, pct } from '../lib/format';
import { pressure } from '../lib/scale';

/** Reasons chips + the math line for one dish. */
export function DishDetail({ dish, rank }: { dish: Dish; rank: number }) {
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
        {dish.reasons.length === 0 && <li className="chip neutral">Sin presión: precio base</li>}
        {dish.reasons.map((r) => (
          <li key={r.text} className={`chip ${r.kind}`}>
            {r.kind === 'down' ? '↓' : '↑'} {r.text}
          </li>
        ))}
      </ul>
      <p className="math">
        Puesto {rank} → popularidad {dish.popularity.toFixed(2)} → rango {pct(dish.band_low)}…{pct(dish.band_high)} →
        presión {s >= 0 ? '+' : '−'}
        {Math.abs(s).toFixed(2)} → sin tope {pct(dish.raw)} → <strong>final {pct(dish.adj)}</strong>
      </p>
    </section>
  );
}
