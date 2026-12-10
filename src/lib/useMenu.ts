import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Dish, Policy, Snapshot } from './types';

const DISH_COLS =
  'id,name,base_price,price,sales_today,adj,raw,popularity,band_low,band_high,reasons';

export async function fetchSnapshot(): Promise<Snapshot> {
  const [dishes, policy] = await Promise.all([
    supabase.from('dishes').select(DISH_COLS).order('sales_today', { ascending: false }).order('id'),
    supabase.from('price_policy').select('down_cold,down_star,up_cold,up_star').eq('id', 1).single(),
  ]);
  if (dishes.error) throw dishes.error;
  if (policy.error) throw policy.error;
  return { at: new Date().toISOString(), policy: policy.data as Policy, dishes: dishes.data as Dish[] };
}

/** Initial load from tables, then live `snapshot` broadcasts on topic `menu`. */
export function useMenu() {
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
