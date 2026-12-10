import { Login } from '../components/Login';
import { useAuth } from '../lib/useAuth';
import Admin from './Admin';

/** /admin: real accounts only. Guests and signed-out visitors get the account form. */
export default function AdminGate() {
  const { loading, isStaff } = useAuth();
  if (loading) return <p className="status">Cargando…</p>;
  if (!isStaff) return <Login mode="admin" />;
  return <Admin />;
}
