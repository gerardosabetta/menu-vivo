import { AnimatePresence, motion } from 'motion/react';
import { T } from '../lib/motion';
import type { Dish, Policy } from '../lib/types';
import { AXIS_MAX, AXIS_MIN, AXIS_SPAN } from '../lib/scale';
import { pct } from '../lib/format';
import { useI18n } from '../lib/i18n';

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
  const { t } = useI18n();
  const up = `${px(0)},${py(policy.up_cold)} ${px(1)},${py(policy.up_star)}`;
  const down = `${px(1)},${py(-policy.down_star)} ${px(0)},${py(-policy.down_cold)}`;

  return (
    <svg className="cone" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={t.coneAria}>
      {TICKS.map((t) => (
        <g key={t}>
          <line x1={M.l} x2={W - M.r} y1={py(t)} y2={py(t)} className={t === 0 ? 'cone-zero' : 'cone-grid'} />
          <text x={M.l - 8} y={py(t) + 4} className="cone-tick" textAnchor="end">
            {t > 0 ? `+${t}` : t}%
          </text>
        </g>
      ))}

      {/* A policy change morphs the cone instead of redrawing it */}
      <motion.polygon initial={false} animate={{ points: `${px(0)},${py(0)} ${up} ${px(1)},${py(0)}` }} transition={T.value} className="cone-up" />
      <motion.polygon initial={false} animate={{ points: `${px(0)},${py(0)} ${px(1)},${py(0)} ${down}` }} transition={T.value} className="cone-down" />
      <motion.polyline initial={false} animate={{ points: up }} transition={T.value} className="cone-edge up" />
      <motion.polyline initial={false} animate={{ points: down }} transition={T.value} className="cone-edge down" />

      <motion.text initial={false} animate={{ y: py(policy.up_star) - 8 }} transition={T.value}
        x={px(1) - 4} textAnchor="end" className="cone-label up">
        +{policy.up_star}%
      </motion.text>
      <motion.text initial={false} animate={{ y: py(-policy.down_cold) + 18 }} transition={T.value}
        x={px(0) + 4} className="cone-label down">
        −{policy.down_cold}%
      </motion.text>

      <text x={px(0)} y={H - 14} className="cone-axis">{t.noSale}</text>
      <text x={px(1)} y={H - 14} textAnchor="end" className="cone-axis">{t.star}</text>
      <text x={(px(0) + px(1)) / 2} y={H - 14} textAnchor="middle" className="cone-axis muted">
        {t.popularity}
      </text>

      {dishes.map((d) => {
        const isSel = d.id === selected;
        return (
          <motion.g key={d.id} className={`cone-dot ${isSel ? 'sel' : ''} ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}
            initial={false}
            animate={{ x: px(d.popularity), y: py(d.adj) }}
            transition={T.value}
            whileHover={{ scale: 1.15 }}
            onClick={() => onSelect(d.id)}>
            <motion.circle initial={false} animate={{ r: isSel ? 11 : 8 }} transition={T.quick} />
            <AnimatePresence>
              {isSel && (
                <motion.text key="label" x={14} y={5} className="cone-dot-label"
                  initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 14 }} exit={{ opacity: 0 }} transition={T.move}>
                  {d.name} {pct(d.adj)}
                </motion.text>
              )}
            </AnimatePresence>
            <title>{`${d.name}: ${pct(d.adj)}`}</title>
          </motion.g>
        );
      })}
      <text x={W - M.r} y={M.t - 4} textAnchor="end" className="cone-axis muted">
        {t.adjustAxis(AXIS_MIN, AXIS_MAX)}
      </text>
    </svg>
  );
}
