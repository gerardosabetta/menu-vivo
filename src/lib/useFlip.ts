import { useLayoutEffect, useRef } from 'react';

/**
 * FLIP animation for reordering lists: rows slide from their old position to the new one.
 * Usage: const ref = useFlip(orderKey); <li ref={ref(id)} ...>
 */
export function useFlip(orderKey: string) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const lastTops = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const tops = new Map<string, number>();
    nodes.current.forEach((el, id) => {
      const top = el.getBoundingClientRect().top;
      tops.set(id, top);
      const prev = lastTops.current.get(id);
      if (prev === undefined || prev === top) return;
      el.style.transition = 'none';
      el.style.transform = `translateY(${prev - top}px)`;
      requestAnimationFrame(() => {
        el.style.transition = 'transform 600ms cubic-bezier(.2,.8,.2,1)';
        el.style.transform = '';
      });
    });
    lastTops.current = tops;
  }, [orderKey]);

  return (id: string) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(id, el);
    else nodes.current.delete(id);
  };
}
