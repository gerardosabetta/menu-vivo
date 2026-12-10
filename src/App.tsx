import { useMenu } from './lib/useMenu';
import { money, pct } from './lib/format';

export default function App() {
  const { snapshot, error } = useMenu();

  if (error) return <p className="status error">Error: {error}</p>;
  if (!snapshot) return <p className="status">Cargando menú…</p>;

  return (
    <main className="phone">
      <header>
        <h1>Menú Vivo</h1>
        <p className="sub">Los precios se ajustan solos según stock, vencimientos y lo que más se pide.</p>
      </header>
      <ol className="menu">
        {snapshot.dishes.map((d, i) => (
          <li key={d.id} className="dish">
            <span className="rank">{i + 1}</span>
            <div className="info">
              <h2>{d.name}</h2>
              <p className="sold">{d.sales_today} vendidos hoy</p>
            </div>
            <div className="prices">
              {d.price !== d.base_price && <s className="base">{money(d.base_price)}</s>}
              <strong className="price">{money(d.price)}</strong>
              <span className={`adj ${d.adj < 0 ? 'down' : d.adj > 0 ? 'up' : ''}`}>{pct(d.adj)}</span>
            </div>
          </li>
        ))}
      </ol>
    </main>
  );
}
