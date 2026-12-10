import { AnimatePresence, motion } from 'motion/react';
import { T } from '../lib/motion';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../lib/i18n';

export type ToastKind = 'ok' | 'err' | 'info' | 'restock';
type Toast = { id: number; text: string; kind: ToastKind };

type Api = {
  /** Adds a toast; it stays `ttl` ms (0 = until updated/dismissed). Returns its id. */
  push: (text: string, kind?: ToastKind, ttl?: number) => number;
  update: (id: number, text: string, kind?: ToastKind, ttl?: number) => void;
  dismiss: (id: number) => void;
  /** "Restockeando Pollo en 4", ticking down one number per second, then "Pollo restockeado". */
  restockCountdown: (name: string, seconds: number) => void;
};

const Ctx = createContext<Api | null>(null);
const MAX = 6;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const { t } = useI18n();
  const seq = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  const arm = useCallback(
    (id: number, ttl: number) => {
      clearTimeout(timers.current.get(id));
      if (ttl > 0) timers.current.set(id, setTimeout(() => dismiss(id), ttl));
    },
    [dismiss],
  );

  const push = useCallback(
    (text: string, kind: ToastKind = 'info', ttl = 3500) => {
      const id = ++seq.current;
      setToasts((ts) => [...ts, { id, text, kind }].slice(-MAX));
      arm(id, ttl);
      return id;
    },
    [arm],
  );

  const update = useCallback(
    (id: number, text: string, kind?: ToastKind, ttl?: number) => {
      setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, text, kind: kind ?? t.kind } : t)));
      if (ttl !== undefined) arm(id, ttl);
    },
    [arm],
  );

  const restockCountdown = useCallback(
    (name: string, seconds: number) => {
      // One number at a time: "Restockeando Pan en 4" → 3 → 2 → 1
      const label = (n: number) => t.restocking(name, n);
      const id = push(label(seconds), 'restock', 0);
      for (let n = seconds - 1; n >= 1; n--) setTimeout(() => update(id, label(n)), (seconds - n) * 1000);
      setTimeout(() => update(id, t.restocked(name), 'ok', 2500), seconds * 1000);
    },
    [push, update, t],
  );

  const api = useMemo(() => ({ push, update, dismiss, restockCountdown }), [push, update, dismiss, restockCountdown]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <ol className="toasts" aria-live="polite">
        <AnimatePresence initial={false} mode="popLayout">
          {toasts.map((t) => (
            <motion.li key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}
              layout transition={T.move}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98, transition: T.quick }}>
              {t.text}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </Ctx.Provider>
  );
}

export function useToasts() {
  const api = useContext(Ctx);
  if (!api) throw new Error('useToasts outside ToastProvider');
  return api;
}
