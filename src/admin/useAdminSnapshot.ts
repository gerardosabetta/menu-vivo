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
  /** 'invitado', the account's email name, or null for orders placed before login existed */
  who: string | null;
};

export type AdminIngredient = {
  id: string;
  name: string;
  unit: 'kg' | 'u';
  stock: number;
  days: number;
  expires_on: string;
};

/** Admin snapshot from public.menu_snapshot(): sent on the private `admin` channel (migration 20261210020000_auth.sql). */
export type AdminSnapshot = Snapshot & {
  ingredients: AdminIngredient[];
  orders: { count: number; revenue: number; revenue_base: number; recent: AdminOrder[] };
};

/** Initial load via rpc('admin_snapshot') (real accounts only), then `snapshot` broadcasts on the private `admin` channel. */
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
      .rpc('admin_snapshot')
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
      .channel('admin', { config: { private: true } })
      .on('broadcast', { event: 'snapshot' }, ({ payload }) => accept(payload as AdminSnapshot));
    // Private channel: Realtime checks the user's JWT against the realtime.messages policy, so set it first
    supabase.realtime.setAuth().then(() =>
      channel.subscribe((status) => {
        setLive(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') refetch();
      }),
    );
    return () => {
      supabase.removeChannel(channel);
    };
  }, [refetch, accept]);

  return { snapshot, error, live, receivedAt };
}
