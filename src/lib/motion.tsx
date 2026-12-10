import { useEffect } from 'react';
import { animate, motion, useMotionValue, useTransform, type Transition } from 'motion/react';

/** One easing curve and three durations for the whole app (same curve as --ease in CSS). */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const T = {
  /** feedback: press, small state changes */
  quick: { duration: 0.15, ease: EASE } satisfies Transition,
  /** things entering or moving: rows, toasts, dots */
  move: { duration: 0.45, ease: EASE } satisfies Transition,
  /** values the room watches change: prices, percentages, the cone */
  value: { duration: 0.7, ease: EASE } satisfies Transition,
};

/** A number that tweens from its previous value to the new one instead of jumping. */
export function Tween({ value, format }: { value: number; format: (n: number) => string }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, format);
  useEffect(() => {
    const controls = animate(mv, value, T.value);
    return () => controls.stop();
  }, [mv, value]);
  return <motion.span>{text}</motion.span>;
}
