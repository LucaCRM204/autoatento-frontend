/**
 * Panel superadmin > Avisos: cupos de IA al 80 % / 100 %, tope global superado
 * y pedidos de "más respuestas" de los dueños. Se marcan como resueltos a mano.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Aviso, fecha, toast } from './ui';
import { ir } from './nav';
import { EVENTO_AVISOS } from './avisosNuevos';

export interface AvisoPanel {
  id: number; tenant_id: number | null; tenant_slug: string | null; tenant_nombre: string | null;
  tipo: string; nivel: 'info' | 'alerta' | 'critico'; titulo: string; detalle: Record<string, unknown> | null;
  estado: 'nuevo' | 'resuelto'; resuelto_por: string | null; resuelto_at: string | null; created_at: string;
}

const NIVEL: Record<AvisoPanel['nivel'], string> = {
  info: 'bg-sky-100 text-sky-800', alerta: 'bg-amber-100 text-amber-800', critico: 'bg-red-100 text-red-800',
};
const TIPO: Record<string, string> = {
  ia_80: 'IA al 80 %', ia_100: 'IA agotada', ia_tope_global: 'Tope global', ia_solicitud: 'Pide más respuestas',
};

export default function Avisos() {
  const [filtro, setFiltro] = useState<'nuevo' | 'todos'>('nuevo');
  const [lista, setLista] = useState<AvisoPanel[] | null>(null);
  const [error, setError] = useState('');
  const [resolviendo, setResolviendo] = useState<number | null>(null);

  const cargar = useCallback(() => {
    sa.get('/avisos', { params: filtro === 'nuevo' ? { estado: 'nuevo' } : {} })
      .then((r) => {
        setLista(r.data.avisos);
        setError('');
        window.dispatchEvent(new CustomEvent(EVENTO_AVISOS, { detail: r.data.nuevos }));
      })
      .catch((e) => setError(errorDe(e)));
  }, [filtro]);
  useEffect(cargar, [cargar]);

  const resolver = async (a: AvisoPanel) => {
    setResolviendo(a.id);
    try {
      const r = await sa.post(`/avisos/${a.id}/resolver`);
      window.dispatchEvent(new CustomEvent(EVENTO_AVISOS, { detail: r.data.nuevos }));
      toast('Aviso marcado como resuelto');
      cargar();
    } catch (e) {
      toast(errorDe(e), 'error');
    } finally {
      setResolviendo(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Avisos</h1>
        <div className="flex gap-1 text-sm" role="tablist">
          {(['nuevo', 'todos'] as const).map((f) => (
            <button key={f} role="tab" aria-selected={filtro === f} onClick={() => setFiltro(f)}
              className={`px-3 py-1.5 rounded-full border ${filtro === f ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
              {f === 'nuevo' ? 'Sin resolver' : 'Todos'}
            </button>
          ))}
        </div>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!lista && !error && <p className="text-sm text-slate-500">Cargando…</p>}
      {lista && lista.length === 0 && (
        <Card><p className="text-sm text-slate-500">
          {filtro === 'nuevo' ? 'No hay avisos sin resolver. Acá aparecen los tenants que llegan al 80 % o al 100 % de su cupo de IA, los pedidos de más respuestas y el tope global de gasto.' : 'Todavía no hubo avisos.'}
        </p></Card>
      )}
      {lista && lista.length > 0 && (
        <ul className="space-y-3">
          {lista.map((a) => (
            <li key={a.id} className={`bg-white rounded-xl border p-4 ${a.estado === 'nuevo' ? 'border-slate-300' : 'border-slate-200 opacity-70'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`px-2 py-0.5 rounded-full font-semibold ${NIVEL[a.nivel]}`}>{TIPO[a.tipo] || a.tipo}</span>
                    <span className="text-slate-500">{fecha(a.created_at)}</span>
                    {a.estado === 'resuelto' && <span className="text-slate-500">· resuelto por {a.resuelto_por} el {fecha(a.resuelto_at)}</span>}
                  </div>
                  <p className="text-sm text-slate-900">{a.titulo}</p>
                  {a.tipo === 'ia_solicitud' && a.detalle && (
                    <p className="text-xs text-slate-600">
                      Pide {Number(a.detalle.respuestas || 0).toLocaleString('es-AR')} respuestas
                      {a.detalle.pedido_por ? ` · ${String(a.detalle.pedido_por)}` : ''}
                      {a.detalle.mensaje ? ` · “${String(a.detalle.mensaje)}”` : ''}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {a.tenant_id && (
                    <Button variante="secundario" onClick={() => ir(`/t/${a.tenant_id}/ia`)}>
                      {a.tipo === 'ia_solicitud' && a.estado === 'nuevo' ? 'Habilitar paquete' : `Ver ${a.tenant_slug || 'tenant'}`}
                    </Button>
                  )}
                  {a.tipo === 'ia_tope_global' && <Button variante="secundario" onClick={() => ir('/ia')}>Ver tope</Button>}
                  {a.estado === 'nuevo' && (
                    <Button variante="fantasma" disabled={resolviendo === a.id} onClick={() => resolver(a)}>
                      {resolviendo === a.id ? 'Guardando…' : 'Marcar resuelto'}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
