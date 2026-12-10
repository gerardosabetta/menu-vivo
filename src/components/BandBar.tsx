import { motion } from 'motion/react';
import { AXIS_MIN, AXIS_SPAN } from '../lib/scale';
import { T } from '../lib/motion';

const W = 200;
const H = 24;
const x = (v: number) => ((v - AXIS_MIN) / AXIS_SPAN) * W;

/** Allowed discount (red) and increase (blue) range; dashed tick = raw, dot = adj. Values glide when they change. */
export function BandBar({ low, high, raw, adj }: { low: number; high: number; raw: number; adj: number }) {
  const zero = x(0);
  return (
    <svg className="bandbar" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
      aria-label={`Rango ${low}% a +${high}%, ajuste ${adj}%`}>
      <rect x={0} y={H / 2 - 1} width={W} height={2} className="bb-axis" />
      <motion.rect initial={false} animate={{ x: x(low), width: zero - x(low) }} transition={T.value}
        y={5} height={H - 10} className="bb-down" rx={2} />
      <motion.rect initial={false} animate={{ width: x(high) - zero }} transition={T.value}
        x={zero} y={5} height={H - 10} className="bb-up" rx={2} />
      <line x1={zero} x2={zero} y1={1} y2={H - 1} className="bb-zero" />
      <motion.line initial={false} animate={{ x1: x(raw), x2: x(raw) }} transition={T.value}
        y1={1} y2={H - 1} className="bb-raw" />
      <motion.circle initial={false} animate={{ cx: x(adj) }} transition={T.value}
        cy={H / 2} r={5} className="bb-adj" />
    </svg>
  );
}
