import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Snapshot } from '../lib/types';

export type AdminOrder = {
  id: number;
  dish_id: string;
  name: string;
  price: number | null;
  base_price: number | null;
  at: string;
};

export type AdminIngredient = {
  id: string;
  name: string;
  unit: 'kg' | 'u';
  stock: number;
  days: number;
};

/** The `menu` snapshot as built by public.menu_snapshot() (migration 20261210010000_admin.sql). */
export type AdminSnapshot = Snapshot & {
  ingredients: AdminIngredient[];
  orders: { count: number; revenue: number; revenue_base: number; recent: AdminOrder[] };
};

/** Initial load via rpc('menu_snapshot'), then every `snapshot` broadcast on topic `menu`. */
export function useAdminSnapshot() {
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [receivedAt, setReceivedAt] = useState<number>(0);

  const accept = useCallback((s: AdminSnapshot) => {
    // Older clients' broadcasts never lack these keys after the migration, but guard anyway
    if (!s.orders || !s.ingredients) return;
    setSnapshot(s);
    setReceivedAt(Date.now());
  }, []);

  const refetch = useCallback(() => {
    supabase
      .rpc('menu_snapshot')
      .then(({ data, error: e }) => {
        if (e) setError(e.message);
        else {
          setError(null);
          accept(data as AdminSnapshot);
        }
      });
  }, [accept]);

  useEffect(() => {
    refetch();
    const channel = supabase
      .channel('menu')
      .on('broadcast', { event: 'snapshot' }, ({ payload }) => accept(payload as AdminSnapshot))
      .subscribe((status) => {
        setLive(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') refetch();
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [refetch, accept]);

  return { snapshot, error, live, receivedAt };
}
