import { AXIS_MIN, AXIS_SPAN } from '../lib/scale';

const W = 200;
const H = 24;
const x = (v: number) => ((v - AXIS_MIN) / AXIS_SPAN) * W;

/** Allowed discount (red) and increase (blue) range; dashed tick = raw, dot = adj. */
export function BandBar({ low, high, raw, adj }: { low: number; high: number; raw: number; adj: number }) {
  const zero = x(0);
  return (
    <svg className="bandbar" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
      aria-label={`Rango ${low}% a +${high}%, ajuste ${adj}%`}>
      <rect x={0} y={H / 2 - 1} width={W} height={2} className="bb-axis" />
      <rect x={x(low)} y={5} width={zero - x(low)} height={H - 10} className="bb-down" rx={2} />
      <rect x={zero} y={5} width={x(high) - zero} height={H - 10} className="bb-up" rx={2} />
      <line x1={zero} x2={zero} y1={1} y2={H - 1} className="bb-zero" />
      <line x1={x(raw)} x2={x(raw)} y1={1} y2={H - 1} className="bb-raw" />
      <circle cx={x(adj)} cy={H / 2} r={5} className="bb-adj" />
    </svg>
  );
}
