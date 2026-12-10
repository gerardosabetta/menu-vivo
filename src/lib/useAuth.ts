import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

/**
 * Current Supabase session.
 * - guest: anonymous sign-in → can order (place_order)
 * - staff: email + password account → can also open /admin
 */
export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const user = session?.user ?? null;
  const isGuest = !!user?.is_anonymous;
  return { session, user, loading, isGuest, isStaff: !!user && !isGuest };
}

export const signOut = () => supabase.auth.signOut();
