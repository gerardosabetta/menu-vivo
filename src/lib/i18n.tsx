import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/**
 * i18n without a library: one typed dictionary per language (en must match es key for key, or the build fails),
 * plus translators for the Spanish text the database generates (reasons, ingredient names).
 * Dish names stay in Spanish on purpose: they are the restaurant's menu.
 */
export type Lang = 'es' | 'en';

const es = {
  brand: 'Menú Vivo',
  loading: 'Cargando…',
  loadingMenu: 'Cargando menú…',
  error: (m: string) => `Error: ${m}`,
  signOut: 'Salir',
  guest: 'Invitado',
  // login
  loginPhone: 'Precios que se ajustan solos. Entrá para pedir.',
  loginAdmin: 'El backoffice es para cuentas reales. Entrá con Google.',
  loginGuestNote: 'Estás como invitado: podés pedir, pero no ver el backoffice.',
  enterGuest: 'Entrar como invitado',
  entering: 'Entrando…',
  continueGoogle: 'Continuar con Google',
  openingGoogle: 'Abriendo Google…',
  googleDisabled: 'El acceso con Google todavía no está habilitado en Supabase.',
  // phone
  phoneSub: 'Los precios se ajustan solos según stock, vencimientos y lo que más se pide.',
  offerOfDay: 'Oferta del día',
  top: (n: number) => `Top ${n}`,
  soldToday: (n: number) => `${n} vendidos hoy`,
  soldOut: 'Sin stock',
  order: (price: string) => `Pedir · ${price}`,
  ordered: (dish: string, price: string) => `Pedido: ${dish} · ${price}`,
  outOf: (ing: string, dish: string) => `Sin stock de ${ing}: ${dish} no disponible`,
  sessionExpired: 'Tu sesión venció, volvé a entrar',
  orderFailed: (dish: string) => `No se pudo pedir ${dish}, probá de nuevo`,
  // toasts
  restocking: (ing: string, n: number) => `Restockeando ${ing} en ${n}`,
  restocked: (ing: string) => `${ing} restockeado`,
  // screen
  screenSub: 'Los platos populares casi no se mueven; los que no se venden bajan fuerte.',
  live: 'En vivo',
  connecting: 'Conectando',
  scanToOrder: 'Escaneá y pedí',
  colDish: 'Plato',
  colSold: 'Vendidos',
  colPrice: 'Precio',
  colAdj: 'Ajuste',
  offer: 'Oferta',
  liveOrders: 'Pedidos en vivo',
  noOrders: 'Todavía no entró ningún pedido',
  ago: (s: number) => (s < 60 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`),
  ingredients: 'Ingredientes',
  depleted: 'Agotado',
  expiry: (d: number) => (d < 0 ? 'vencido' : d === 0 ? 'vence hoy' : d === 1 ? 'vence mañana' : `vence en ${d} d`),
  // cone + detail
  coneAria: 'Rango permitido de ajuste según popularidad',
  noSale: 'no se vende',
  star: 'estrella',
  popularity: 'popularidad →',
  adjustAxis: (min: number, max: number) => `ajuste ↑ (${min}% … +${max}%)`,
  noPressure: 'Sin presión: precio base',
  math: (rank: number, p: string, lo: string, hi: string, s: string, raw: string) =>
    `Puesto ${rank} → popularidad ${p} → rango ${lo}…${hi} → presión ${s} → sin tope ${raw} →`,
  final: (adj: string) => `final ${adj}`,
  // candles
  priceOf: (dish: string) => `Precio de ${dish}`,
  periodAria: 'Período de cada vela',
  candlesAria: (dish: string, s: number) => `Velas de precio de ${dish}, ${s} segundos cada una`,
  open: 'Apertura',
  high: 'Máximo',
  low: 'Mínimo',
  close: 'Cierre',
  base: 'base',
  // admin
  views: 'Vista',
  backoffice: 'Backoffice',
  client: 'Cliente',
  screen: 'Pantalla',
  reconnecting: 'Reconectando…',
  updated: (ago: string) => ` · actualizado ${ago}`,
  todayService: 'Servicio de hoy',
  todaySub: 'Precios recalculados en Postgres con cada lote de pedidos',
  priceCone: 'Cono de precios',
  priceConeSub: 'cuanto más popular, menos se mueve',
  salesRanking: 'Ranking por ventas',
  salesRankingSub: 'tocá un plato para ver por qué',
  stockExpiry: 'stock · vence',
  stOrders: 'Pedidos',
  stSinceReset: 'desde el último reinicio',
  stRevenue: 'Ingresos',
  stVsMenu: (d: string) => `${d} vs precio de carta`,
  stNoOrders: 'sin pedidos todavía',
  stExpiring: 'Por vencer (≤ 2 días)',
  stOffers: 'Ofertas activas',
  stOfferOfDay: (name: string, adj: string) => `Oferta del día: ${name} ${adj}`,
  stNoOffer: 'ningún plato con −3% o más',
  noPressureMenu: 'Sin presión, precio de carta',
  colRange: 'Rango permitido',
  colVsMenu: 'vs carta',
  menuPrice: 'precio de carta',
  uncapped: (v: string) => `sin tope ${v}`,
  expiryShort: (d: number) => (d <= 0 ? 'vence hoy' : d === 1 ? 'vence mañana' : d <= 2 ? `vence en ${d} d` : `${d} días`),
  expiryOf: (ing: string) => `Vencimiento de ${ing}`,
  restock: 'Restockear',
  restockingBtn: 'Restockeando…',
  restockFailed: (ing: string, m: string) => `No se pudo restockear ${ing}: ${m}`,
  restockFailed2: (ing: string, m: string) => `Falló el restock de ${ing}: ${m}`,
  expiryFailed: (m: string) => `No se pudo cambiar el vencimiento: ${m}`,
  expiryChanged: (ing: string, date: string) => `${ing} ahora vence el ${date}`,
  policy: 'Política de precios',
  policyHint: 'Cada cambio recalcula todos los precios al instante',
  policyFailed: (m: string) => `No se pudo cambiar la política: ${m}`,
  pDownCold: 'Baja máx. si no sale',
  pUpCold: 'Suba máx. si no sale',
  pDownStar: 'Baja máx. si es estrella',
  pUpStar: 'Suba máx. si es estrella',
  demo: 'Demo',
  simOrders: 'Pedidos simulados',
  paused: 'en pausa',
  perSecond: (r: string) => `${r} por segundo`,
  simAria: 'Pedidos simulados por segundo',
  simFailed: (m: string) => `No se pudo cambiar la simulación: ${m}`,
  resetDemo: 'Reiniciar demo',
  resetting: 'Reiniciando…',
  confirmReset: 'Tocá de nuevo para confirmar',
  resetHint: 'Borra los pedidos y vuelve stock, ventas, vencimientos y política al inicio',
  resetDone: 'Demo reiniciada: stock, ventas y precios de inicio',
  resetFailed: (m: string) => `No se pudo reiniciar: ${m}`,
  nothingExpiring: 'nada por vencer',
  loadFailed: (m: string) => `No se pudo cargar: ${m}`,
  lastOrder: (n: string) => `último #${n}`,
};

type Dict = typeof es;

const en: Dict = {
  brand: 'Menú Vivo',
  loading: 'Loading…',
  loadingMenu: 'Loading menu…',
  error: (m) => `Error: ${m}`,
  signOut: 'Sign out',
  guest: 'Guest',
  loginPhone: 'Prices that adjust themselves. Sign in to order.',
  loginAdmin: 'The back office is for real accounts. Continue with Google.',
  loginGuestNote: 'You are a guest: you can order, but not open the back office.',
  enterGuest: 'Continue as guest',
  entering: 'Signing in…',
  continueGoogle: 'Continue with Google',
  openingGoogle: 'Opening Google…',
  googleDisabled: 'Google sign-in is not enabled in Supabase yet.',
  phoneSub: 'Prices adjust themselves from stock, expiry dates and what people order most.',
  offerOfDay: "Today's deal",
  top: (n) => `Top ${n}`,
  soldToday: (n) => `${n} sold today`,
  soldOut: 'Sold out',
  order: (price) => `Order · ${price}`,
  ordered: (dish, price) => `Ordered: ${dish} · ${price}`,
  outOf: (ing, dish) => `Out of ${ing}: ${dish} unavailable`,
  sessionExpired: 'Your session expired, sign in again',
  orderFailed: (dish) => `Could not order ${dish}, try again`,
  restocking: (ing, n) => `Restocking ${ing} in ${n}`,
  restocked: (ing) => `${ing} restocked`,
  screenSub: "Popular dishes barely move; dishes that don't sell get cut hard.",
  live: 'Live',
  connecting: 'Connecting',
  scanToOrder: 'Scan to order',
  colDish: 'Dish',
  colSold: 'Sold',
  colPrice: 'Price',
  colAdj: 'Change',
  offer: 'Deal',
  liveOrders: 'Live orders',
  noOrders: 'No orders yet',
  ago: (s) => (s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`),
  ingredients: 'Ingredients',
  depleted: 'Out',
  expiry: (d) => (d < 0 ? 'expired' : d === 0 ? 'expires today' : d === 1 ? 'expires tomorrow' : `expires in ${d} d`),
  coneAria: 'Allowed price change by popularity',
  noSale: "doesn't sell",
  star: 'star',
  popularity: 'popularity →',
  adjustAxis: (min, max) => `change ↑ (${min}% … +${max}%)`,
  noPressure: 'No pressure: base price',
  math: (rank, p, lo, hi, s, raw) =>
    `Rank ${rank} → popularity ${p} → range ${lo}…${hi} → pressure ${s} → uncapped ${raw} →`,
  final: (adj) => `final ${adj}`,
  priceOf: (dish) => `${dish} price`,
  periodAria: 'Period of each candle',
  candlesAria: (dish, s) => `${dish} price candles, ${s} seconds each`,
  open: 'Open',
  high: 'High',
  low: 'Low',
  close: 'Close',
  base: 'base',
  views: 'View',
  backoffice: 'Back office',
  client: 'Customer',
  screen: 'Screen',
  reconnecting: 'Reconnecting…',
  updated: (ago) => ` · updated ${ago}`,
  todayService: "Today's service",
  todaySub: 'Prices recalculated in Postgres with every batch of orders',
  priceCone: 'Price cone',
  priceConeSub: 'the more popular, the less it moves',
  salesRanking: 'Sales ranking',
  salesRankingSub: 'tap a dish to see why',
  stockExpiry: 'stock · expiry',
  stOrders: 'Orders',
  stSinceReset: 'since the last reset',
  stRevenue: 'Revenue',
  stVsMenu: (d) => `${d} vs menu price`,
  stNoOrders: 'no orders yet',
  stExpiring: 'Expiring (≤ 2 days)',
  stOffers: 'Active deals',
  stOfferOfDay: (name, adj) => `Today's deal: ${name} ${adj}`,
  stNoOffer: 'no dish at −3% or more',
  noPressureMenu: 'No pressure, menu price',
  colRange: 'Allowed range',
  colVsMenu: 'vs menu',
  menuPrice: 'menu price',
  uncapped: (v) => `uncapped ${v}`,
  expiryShort: (d) => (d <= 0 ? 'expires today' : d === 1 ? 'expires tomorrow' : d <= 2 ? `expires in ${d} d` : `${d} days`),
  expiryOf: (ing) => `${ing} expiry date`,
  restock: 'Restock',
  restockingBtn: 'Restocking…',
  restockFailed: (ing, m) => `Could not restock ${ing}: ${m}`,
  restockFailed2: (ing, m) => `Restock of ${ing} failed: ${m}`,
  expiryFailed: (m) => `Could not change the expiry date: ${m}`,
  expiryChanged: (ing, date) => `${ing} now expires on ${date}`,
  policy: 'Pricing policy',
  policyHint: 'Every change reprices everything instantly',
  policyFailed: (m) => `Could not change the policy: ${m}`,
  pDownCold: "Max cut if it doesn't sell",
  pUpCold: "Max raise if it doesn't sell",
  pDownStar: 'Max cut if it is a star',
  pUpStar: 'Max raise if it is a star',
  demo: 'Demo',
  simOrders: 'Simulated orders',
  paused: 'paused',
  perSecond: (r) => `${r} per second`,
  simAria: 'Simulated orders per second',
  simFailed: (m) => `Could not change the simulation: ${m}`,
  resetDemo: 'Reset demo',
  resetting: 'Resetting…',
  confirmReset: 'Tap again to confirm',
  resetHint: 'Deletes orders and resets stock, sales, expiry dates and policy',
  resetDone: 'Demo reset: starting stock, sales and prices',
  resetFailed: (m) => `Could not reset: ${m}`,
  nothingExpiring: 'nothing expiring',
  loadFailed: (m) => `Could not load: ${m}`,
  lastOrder: (n) => `last #${n}`,
};

const DICTS: Record<Lang, Dict> = { es, en };

/** Ingredient names come from the database in Spanish */
const INGREDIENTS_EN: Record<string, string> = {
  pollo: 'chicken', 'carne picada': 'ground beef', bife: 'steak', ricota: 'ricotta', muzzarella: 'mozzarella',
  provolone: 'provolone', chorizo: 'chorizo', 'verdura de hoja': 'leafy greens', huevos: 'eggs', pan: 'bread',
};

function ingredient(name: string, lang: Lang) {
  if (lang === 'es') return name;
  const en = INGREDIENTS_EN[name.toLowerCase()];
  if (!en) return name;
  return name[0] === name[0].toUpperCase() ? en[0].toUpperCase() + en.slice(1) : en;
}

/** Reasons are generated by reprice_all() in Spanish; four known shapes are translated here */
function reason(text: string, lang: Lang) {
  if (lang === 'es') return text;
  let m = text.match(/^(.+) vence (hoy|mañana|en (\d+) días)$/);
  if (m) {
    const when = m[2] === 'hoy' ? 'today' : m[2] === 'mañana' ? 'tomorrow' : `in ${m[3]} days`;
    return `${ingredient(m[1], lang)} expires ${when}`;
  }
  m = text.match(/^Sobra (.+): alcanza ([\d.]+) días, vence en (-?\d+)$/);
  if (m) return `Too much ${ingredient(m[1], lang)}: ${m[2]} days of stock, expires in ${m[3]}`;
  m = text.match(/^Queda poco (.+): ([\d.]+) días$/);
  if (m) return `Low on ${ingredient(m[1], lang)}: ${m[2]} days left`;
  m = text.match(/^Top (\d+) en ventas$/);
  if (m) return `Top ${m[1]} in sales`;
  return text;
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: Dict; ing: (n: string) => string; reason: (r: string) => string };
const I18nCtx = createContext<Ctx | null>(null);
const KEY = 'menu-vivo-lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    /* storage blocked */
  }
  return navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    document.documentElement.lang = l;
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* storage blocked */
    }
  }, []);
  const value = useMemo<Ctx>(
    () => ({ lang, setLang, t: DICTS[lang], ing: (n) => ingredient(n, lang), reason: (r) => reason(r, lang) }),
    [lang, setLang],
  );
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const v = useContext(I18nCtx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}

/** ES · EN switch for headers */
export function LangSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={`lang ${className}`} role="group" aria-label="Idioma / Language">
      {(['es', 'en'] as const).map((l) => (
        <button key={l} className={l === lang ? 'on' : ''} aria-pressed={l === lang} onClick={() => setLang(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
