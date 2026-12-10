import type { PublicIngredient } from '../lib/types';
import { useI18n } from '../lib/i18n';

const fmt = (n: number) => (+Number(n).toFixed(1)).toLocaleString('es-AR');

/** Ingredient stock and expiry for the projector. Red = some dish can't be made; orange = expires ≤ 2 days. */
export function IngredientsPanel({ items }: { items: PublicIngredient[] }) {
  const { t, ing } = useI18n();
  if (!items.length) return null;
  return (
    <section className="ings">
      <h3>{t.ingredients}</h3>
      <ul>
        {items.map((i) => (
          <li key={i.id} className={`ing-tile ${i.low ? 'low' : ''} ${i.days <= 2 ? 'soon' : ''}`}>
            <span className="ing-name">{ing(i.name)}</span>
            <span className="ing-stock">{i.low ? t.depleted : `${fmt(i.stock)} ${i.unit}`}</span>
            <span className="ing-exp">{t.expiry(i.days)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
