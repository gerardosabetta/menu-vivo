import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { signOut, useAuth } from '../lib/useAuth';

type Mode = 'phone' | 'admin';

/**
 * Sign-in card.
 * phone: "Entrar como invitado" (anonymous) first, account form second.
 * admin: account form only; guests are told they need a real account.
 */
export function Login({ mode }: { mode: Mode }) {
  const { isGuest } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<null | 'guest' | 'in' | 'up'>(null);
  const [error, setError] = useState<string | null>(null);

  async function guest() {
    setBusy('guest');
    setError(null);
    const { error } = await supabase.auth.signInAnonymously();
    setBusy(null);
    if (error) setError(error.message);
  }

  async function account(e: FormEvent, kind: 'in' | 'up') {
    e.preventDefault();
    setBusy(kind);
    setError(null);
    // A guest who signs in with an account replaces the anonymous session
    if (isGuest) await supabase.auth.signOut();
    const { error } =
      kind === 'in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(null);
    if (error) setError(translate(error.message));
  }

  return (
    <main className="login">
      <h1>Menú Vivo</h1>
      <p className="sub">
        {mode === 'admin'
          ? 'El backoffice es solo para cuentas. Entrá o creá una en segundos.'
          : 'Precios que se ajustan solos. Entrá para pedir.'}
      </p>

      {mode === 'admin' && isGuest && (
        <p className="login-note">
          Estás como invitado: podés pedir, pero no ver el backoffice.{' '}
          <button className="link" onClick={signOut}>Salir</button>
        </p>
      )}

      {mode === 'phone' && (
        <>
          <button className="order login-guest" disabled={busy !== null} onClick={guest}>
            {busy === 'guest' ? 'Entrando…' : 'Entrar como invitado'}
          </button>
          <p className="login-or">o con tu cuenta</p>
        </>
      )}

      <form className="login-form" onSubmit={(e) => account(e, 'in')}>
        <input type="email" required autoComplete="email" placeholder="email@ejemplo.com"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" required minLength={6} autoComplete="current-password"
          placeholder="Contraseña (mín. 6)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="login-actions">
          <button type="submit" className="order" disabled={busy !== null}>
            {busy === 'in' ? 'Entrando…' : 'Entrar'}
          </button>
          <button type="button" className="order secondary" disabled={busy !== null}
            onClick={(e) => account(e, 'up')}>
            {busy === 'up' ? 'Creando…' : 'Crear cuenta'}
          </button>
        </div>
      </form>

      {error && <p className="feedback err">{error}</p>}
    </main>
  );
}

/** Small "who am I · Salir" chip for headers. */
export function AccountChip() {
  const { user, isGuest } = useAuth();
  if (!user) return null;
  return (
    <span className="account-chip">
      {isGuest ? 'Invitado' : user.email}
      <button className="link" onClick={signOut}>Salir</button>
    </span>
  );
}

function translate(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'Email o contraseña incorrectos. ¿Querés crear la cuenta?';
  if (/already registered/i.test(msg)) return 'Ese email ya tiene cuenta: tocá Entrar.';
  if (/at least 6/i.test(msg)) return 'La contraseña necesita al menos 6 caracteres.';
  return msg;
}
