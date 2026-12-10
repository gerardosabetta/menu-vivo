import { Login } from '../components/Login';
import { useAuth } from '../lib/useAuth';
import Admin from './Admin';
import { useI18n } from '../lib/i18n';

/** /admin: real accounts only. Guests and signed-out visitors get the account form. */
export default function AdminGate() {
  const { loading, isStaff } = useAuth();
  const { t } = useI18n();
  if (loading) return <p className="status">{t.loading}</p>;
  if (!isStaff) return <Login mode="admin" />;
  return <Admin />;
}
