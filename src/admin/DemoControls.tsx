import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useToasts } from '../components/Toasts';

const MAX_RATE = 10;

/** Simulator rate (stored in sim_config, read by scripts/simulate.mjs) and a demo reset. Staff only. */
export function DemoControls() {
  const toasts = useToasts();
  const [rate, setRate] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    supabase
      .from('sim_config')
      .select('orders_per_sec')
      .eq('id', 1)
      .single()
      .then(({ data }) => data && setRate(Number(data.orders_per_sec)));
  }, []);

  function changeRate(v: number) {
    setRate(v);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const { error } = await supabase.rpc('admin_set_sim_rate', { p_rate: v });
      if (error) toasts.push(`No se pudo cambiar la simulación: ${error.message}`, 'err');
    }, 250);
  }

  async function reset() {
    if (!confirming) {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 4000);
      return;
    }
    setConfirming(false);
    setResetting(true);
    const { error } = await supabase.rpc('admin_reset_demo');
    setResetting(false);
    if (error) toasts.push(`No se pudo reiniciar: ${error.message}`, 'err');
    else toasts.push('Demo reiniciada: stock, ventas y precios de inicio', 'ok');
  }

  return (
    <div className="demo">
      <h3>Demo</h3>
      <label className="demo-rate">
        <span>Pedidos simulados</span>
        <span className="num">{rate === null ? '–' : rate === 0 ? 'en pausa' : `${rate.toFixed(1)} por segundo`}</span>
        <input
          type="range"
          min={0}
          max={MAX_RATE}
          step={0.5}
          value={rate ?? 0}
          disabled={rate === null}
          onChange={(e) => changeRate(Number(e.target.value))}
          aria-label="Pedidos simulados por segundo"
        />
      </label>
      <button className={`demo-reset ${confirming ? 'confirm' : ''}`} disabled={resetting} onClick={reset}>
        {resetting ? 'Reiniciando…' : confirming ? 'Tocá de nuevo para confirmar' : 'Reiniciar demo'}
      </button>
      <p className="mu xs">Borra los pedidos y vuelve stock, ventas, vencimientos y política al inicio</p>
    </div>
  );
}
