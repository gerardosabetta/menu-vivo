import type { Dish, Policy } from '../lib/types';
import { AXIS_MAX, AXIS_MIN, AXIS_SPAN } from '../lib/scale';
import { pct } from '../lib/format';

const W = 640;
const H = 400;
const M = { l: 56, r: 20, t: 18, b: 52 };
const px = (p: number) => M.l + p * (W - M.l - M.r);
const py = (v: number) => M.t + ((AXIS_MAX - v) / AXIS_SPAN) * (H - M.t - M.b);
const TICKS = [20, 10, 0, -10, -20, -30, -40];

/** The "cone": allowed adjustment band vs popularity, every dish as a dot at (popularity, adj). */
export function Cone({
  policy,
  dishes,
  selected,
  onSelect,
}: {
  policy: Policy;
  dishes: Dish[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const up = `${px(0)},${py(policy.up_cold)} ${px(1)},${py(policy.up_star)}`;
  const down = `${px(1)},${py(-policy.down_star)} ${px(0)},${py(-policy.down_cold)}`;

  return (
    <svg className="cone" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label="Rango permitido de ajuste según popularidad">
      {TICKS.map((t) => (
        <g key={t}>
          <line x1={M.l} x2={W - M.r} y1={py(t)} y2={py(t)} className={t === 0 ? 'cone-zero' : 'cone-grid'} />
          <text x={M.l - 8} y={py(t) + 4} className="cone-tick" textAnchor="end">
            {t > 0 ? `+${t}` : t}%
          </text>
        </g>
      ))}

      <polygon points={`${px(0)},${py(0)} ${up} ${px(1)},${py(0)}`} className="cone-up" />
      <polygon points={`${px(0)},${py(0)} ${px(1)},${py(0)} ${down}`} className="cone-down" />
      <polyline points={up} className="cone-edge up" />
      <polyline points={down} className="cone-edge down" />

      <text x={px(1) - 4} y={py(policy.up_star) - 8} textAnchor="end" className="cone-label up">
        +{policy.up_star}%
      </text>
      <text x={px(0) + 4} y={py(-policy.down_cold) + 18} className="cone-label down">
        −{policy.down_cold}%
      </text>

      <text x={px(0)} y={H - 14} className="cone-axis">no se vende</text>
      <text x={px(1)} y={H - 14} textAnchor="end" className="cone-axis">estrella</text>
      <text x={(px(0) + px(1)) / 2} y={H - 14} textAnchor="middle" className="cone-axis muted">
        popularidad →
      </text>

      {dishes.map((d) => {
        const isSel = d.id === selected;
        return (
          <g key={d.id} className={`cone-dot ${isSel ? 'sel' : ''} ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}
            style={{ transform: `translate(${px(d.popularity)}px, ${py(d.adj)}px)` }}
            onClick={() => onSelect(d.id)}>
            <circle r={isSel ? 11 : 8} />
            {isSel && (
              <text x={14} y={5} className="cone-dot-label">
                {d.name} {pct(d.adj)}
              </text>
            )}
            <title>{`${d.name}: ${pct(d.adj)}`}</title>
          </g>
        );
      })}
      <text x={W - M.r} y={M.t - 4} textAnchor="end" className="cone-axis muted">
        ajuste ↑ ({AXIS_MIN}% … +{AXIS_MAX}%)
      </text>
    </svg>
  );
}
