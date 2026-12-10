import type { PublicIngredient } from '../lib/types';

const fmt = (n: number) => (+Number(n).toFixed(1)).toLocaleString('es-AR');
const expiry = (d: number) => (d < 0 ? 'vencido' : d === 0 ? 'vence hoy' : d === 1 ? 'vence mañana' : `vence en ${d} d`);

/** Ingredient stock and expiry for the projector. Red = some dish can't be made; orange = expires ≤ 2 days. */
export function IngredientsPanel({ items }: { items: PublicIngredient[] }) {
  if (!items.length) return null;
  return (
    <section className="ings">
      <h3>Ingredientes</h3>
      <ul>
        {items.map((i) => (
          <li key={i.id} className={`ing-tile ${i.low ? 'low' : ''} ${i.days <= 2 ? 'soon' : ''}`}>
            <span className="ing-name">{i.name}</span>
            <span className="ing-stock">{i.low ? 'Agotado' : `${fmt(i.stock)} ${i.unit}`}</span>
            <span className="ing-exp">{expiry(i.days)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
