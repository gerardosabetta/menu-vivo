import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { signOut, useAuth } from '../lib/useAuth';

type Mode = 'phone' | 'admin';

/**
 * Sign-in card, all through Supabase Auth.
 * phone: "Entrar como invitado" (anonymous sign-in) or Google.
 * admin: Google only — any real (non-guest) account opens the backoffice.
 */
export function Login({ mode }: { mode: Mode }) {
  const { isGuest } = useAuth();
  const [busy, setBusy] = useState<null | 'guest' | 'google'>(null);
  const [error, setError] = useState<string | null>(null);

  async function guest() {
    setBusy('guest');
    setError(null);
    const { error } = await supabase.auth.signInAnonymously();
    setBusy(null);
    if (error) setError(error.message);
  }

  async function google() {
    setBusy('google');
    setError(null);
    // A guest who signs in with Google replaces the anonymous session
    if (isGuest) await supabase.auth.signOut();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.href },
    });
    // On success the browser leaves for Google; we only get here on error
    if (error) {
      setBusy(null);
      setError(
        /not enabled|unsupported provider/i.test(error.message)
          ? 'El acceso con Google todavía no está habilitado en Supabase.'
          : error.message,
      );
    }
  }

  return (
    <main className="login">
      <h1>Menú Vivo</h1>
      <p className="sub">
        {mode === 'admin'
          ? 'El backoffice es para cuentas reales. Entrá con Google.'
          : 'Precios que se ajustan solos. Entrá para pedir.'}
      </p>

      {mode === 'admin' && isGuest && (
        <p className="login-note">
          Estás como invitado: podés pedir, pero no ver el backoffice.{' '}
          <button className="link" onClick={signOut}>Salir</button>
        </p>
      )}

      {mode === 'phone' && (
        <button className="order login-guest" disabled={busy !== null} onClick={guest}>
          {busy === 'guest' ? 'Entrando…' : 'Entrar como invitado'}
        </button>
      )}

      <button className="order login-google" disabled={busy !== null} onClick={google}>
        <GoogleMark />
        {busy === 'google' ? 'Abriendo Google…' : 'Continuar con Google'}
      </button>

      {error && <p className="feedback err">{error}</p>}
    </main>
  );
}

/** Small "who am I · Salir" chip for headers. */
export function AccountChip() {
  const { user, isGuest } = useAuth();
  if (!user) return null;
  const name = (user.user_metadata?.full_name as string | undefined) ?? user.email;
  return (
    <span className="account-chip">
      {isGuest ? 'Invitado' : name}
      <button className="link" onClick={signOut}>Salir</button>
    </span>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
