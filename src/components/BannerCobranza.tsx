/**
 * Banner de cobranza en todo el CRM: pago vencido, bot sin IA (+10 días),
 * solo lectura (+20) o baja (+45). Lo ven todos los usuarios; el dueño o el
 * admin tienen el botón para pagar. Se actualiza cada 10 minutos y cuando una
 * escritura vuelve con 423 (cuenta en solo lectura).
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { avisar, mensajeDeError } from '../ui/avisos';

type Estado = { estado: string; dias_atraso: number; deuda: number; mensaje: string | null; puede_pagar: boolean };
export const EVENTO_SOLO_LECTURA = 'pymeatenta:solo-lectura';

const pesos = (n: number) => n.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });

/** exportar: qué baja el botón "Exportar mis datos" (por defecto los leads del CRM; Atiendex baja clientes y turnos). null = sin botón. */
export default function BannerCobranza({ onPagar, exportar: exp = { url: '/leads/exportar', archivo: 'mis-leads.xlsx' } }: { onPagar?: () => void; exportar?: { url: string; archivo: string } | null }) {
  const [e, setE] = useState<Estado | null>(null);
  const [exportando, setExportando] = useState(false);
  const cargar = useCallback(() => { api.get('/facturacion/estado').then((r) => setE(r.data)).catch(() => {}); }, []);
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 10 * 60 * 1000);
    window.addEventListener(EVENTO_SOLO_LECTURA, cargar);
    return () => { clearInterval(t); window.removeEventListener(EVENTO_SOLO_LECTURA, cargar); };
  }, [cargar]);

  if (!e || e.estado === 'al_dia' || !e.mensaje) return null;
  const grave = e.estado !== 'vencido';
  const exportar = async () => {
    if (!exp) return;
    setExportando(true);
    try {
      const r = await api.get(exp.url, { responseType: 'blob', timeout: 120000 });
      const url = URL.createObjectURL(r.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exp.archivo;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      avisar(mensajeDeError(err, 'No se pudo exportar. Probá de nuevo o pedíselo al dueño de la cuenta.'), 'error');
    } finally {
      setExportando(false);
    }
  };
  return (
    <div role="alert" className={`mb-4 rounded-lg border p-3 text-sm ${grave ? 'border-red-300 bg-red-50 text-red-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
      <p className="font-medium">{e.mensaje}</p>
      {e.deuda > 0 && <p className="mt-1">Deuda: {pesos(e.deuda)}{e.dias_atraso > 0 ? ` · ${e.dias_atraso} días de atraso` : ''}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {onPagar && <button onClick={onPagar} className="rounded-md bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700">Pagar ahora</button>}
        {exp && (e.estado === 'solo_lectura' || e.estado === 'baja') && (
          <button onClick={exportar} disabled={exportando} className="rounded-md border border-current px-3 py-1.5 font-medium hover:bg-white/60 disabled:opacity-50">
            {exportando ? 'Exportando…' : 'Exportar mis datos (Excel)'}
          </button>
        )}
        {!onPagar && <span className="self-center">Avisale al dueño de la cuenta.</span>}
      </div>
    </div>
  );
}
