import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import type { Dish, RestockNotice, Snapshot } from './types';

export async function fetchSnapshot(): Promise<Snapshot> {
  // Same payload as the public broadcast, including `available` per dish
  const { data, error } = await supabase.rpc('menu_public');
  if (error) throw error;
  return data as Snapshot;
}

/** Initial load from tables, then live `snapshot` broadcasts on topic `menu`. */
export function useMenu(onRestock?: (n: RestockNotice) => void) {
  const restockRef = useRef(onRestock);
  restockRef.current = onRestock;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  const refetch = useCallback(() => {
    fetchSnapshot()
      .then((s) => {
        setSnapshot(s);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    refetch();
    const channel = supabase
      .channel('menu')
      .on('broadcast', { event: 'snapshot' }, ({ payload }) => {
        console.info('[menu] snapshot', (payload as Snapshot).at);
        setSnapshot(payload as Snapshot);
      })
      .on('broadcast', { event: 'restock' }, ({ payload }) => restockRef.current?.(payload as RestockNotice))
      .subscribe((status) => {
        setLive(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') refetch(); // covers reconnects
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [refetch]);

  return { snapshot, error, live, refetch };
}

/** Dish ids of the top 3 by sales (snapshot order is sales_today desc). */
export const topThree = (dishes: Dish[]) => new Set(dishes.slice(0, 3).map((d) => d.id));

/** Most negative adj, only if it is at least a 3% discount. */
export function offerOfTheDay(dishes: Dish[]): Dish | null {
  let best: Dish | null = null;
  for (const d of dishes) if (d.adj <= -3 && (!best || d.adj < best.adj)) best = d;
  return best;
}
