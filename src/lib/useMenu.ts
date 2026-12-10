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

export function useMenu() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  }, [refetch]);

  return { snapshot, error, refetch };
}
