/**
 * Panel superadmin > IA: control de consumo (sin precios). Límite general de
 * respuestas por CRM, tope global de gasto, mensaje de derivación, cantidades
 * sugeridas para habilitar respuestas extra y consumo/costo por CRM.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Field, Input, Textarea, Aviso } from './ui';
import { toast, usd } from './formato';
import { ir } from './nav';

export interface Paquete { respuestas: number }
interface Ajustes { ia_tope_global_usd: number | null; ia_mensaje_derivacion: string; ia_respuestas_mes_default: number; ia_paquetes: Paquete[] }
interface Totales { respuestas: number; costo_usd: number; costo_por_respuesta_usd: number | null }
interface Global { mes: string; gastado_usd: number; respuestas: number; tope_usd: number | null; porcentaje: number | null; superado: boolean }
interface Promedio { respuestas: number; costo_usd: number; costo_por_respuesta_usd: number | null; por_modelo: { modelo: string; origen: string; respuestas: number; costo_usd: number; costo_por_respuesta_usd: number | null }[] }

const num = (n: number) => Number(n).toLocaleString('es-AR');

function mesActual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function IA() {
  const [d, setD] = useState<{ ajustes: Ajustes; global: Global; promedio: Promedio } | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    sa.get('/ia').then((r) => { setD(r.data); setError(''); }).catch((e) => setError(errorDe(e)));
  }, []);
  useEffect(cargar, [cargar]);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">IA</h1>
        <p className="text-sm text-slate-500">Control de consumo de IA por CRM: límite de respuestas, tope global de gasto y costos reales. Una "respuesta de IA" es una llamada al modelo (del bot de WhatsApp o del agente del CRM).</p>
      </div>
      <Resumen global={d.global} promedio={d.promedio} />
      <AjustesGlobales ajustes={d.ajustes} onGuardado={cargar} />
      <Reporte />
    </div>
  );
}

function Resumen({ global, promedio }: { global: Global; promedio: Promedio }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className={`bg-white rounded-xl border p-4 ${global.superado ? 'border-red-300' : 'border-slate-200'}`}>
        <div className="text-xs text-slate-500">Gasto de IA en {global.mes} (todos los CRMs)</div>
        <div className="text-2xl font-bold text-slate-900">{usd(global.gastado_usd)}</div>
        <div className={`text-xs ${global.superado ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
          {global.tope_usd ? `Tope ${usd(global.tope_usd)} · ${global.porcentaje}%${global.superado ? ' · IA EN PAUSA' : ''}` : 'Sin tope global'}
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="text-xs text-slate-500">Respuestas de IA en {global.mes}</div>
        <div className="text-2xl font-bold text-slate-900">{num(global.respuestas)}</div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="text-xs text-slate-500">Costo promedio real por respuesta</div>
        <div className="text-2xl font-bold text-slate-900">{promedio.costo_por_respuesta_usd === null ? '—' : usd(promedio.costo_por_respuesta_usd, 4)}</div>
        <div className="text-xs text-slate-500">{promedio.respuestas ? `Medido en ${num(promedio.respuestas)} respuestas (${usd(promedio.costo_usd)})` : 'Todavía no hay respuestas medidas'}</div>
      </div>
      {promedio.por_modelo.length > 0 && (
        <div className="sm:col-span-3 bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 mb-2">Por modelo y origen (histórico)</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[420px]">
              <thead><tr className="text-left text-slate-500 border-b"><th className="py-1">Modelo</th><th>Origen</th><th className="text-right">Respuestas</th><th className="text-right">Costo</th><th className="text-right">Por respuesta</th></tr></thead>
              <tbody>{promedio.por_modelo.map((m) => (
                <tr key={`${m.modelo}-${m.origen}`} className="border-b last:border-0">
                  <td className="py-1">{m.modelo}</td><td>{m.origen}</td><td className="text-right">{num(m.respuestas)}</td>
                  <td className="text-right">{usd(m.costo_usd)}</td><td className="text-right">{usd(m.costo_por_respuesta_usd, 4)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function AjustesGlobales({ ajustes, onGuardado }: { ajustes: Ajustes; onGuardado: () => void }) {
  const [f, setF] = useState({
    tope: ajustes.ia_tope_global_usd === null ? '' : String(ajustes.ia_tope_global_usd),
    cupo: String(ajustes.ia_respuestas_mes_default ?? 1000),
    mensaje: ajustes.ia_mensaje_derivacion,
  });
  const [paquetes, setPaquetes] = useState<string[]>(ajustes.ia_paquetes.map((p) => String(p.respuestas)));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const guardar = async () => {
    setError('');
    const tope = f.tope.trim() === '' ? null : Number(f.tope);
    const cupo = Number(f.cupo);
    if (tope !== null && (!Number.isFinite(tope) || tope < 0)) return setError('El tope global tiene que ser un monto en dólares (vacío = sin tope)');
    if (!Number.isInteger(cupo) || cupo < 0) return setError('El límite de respuestas por mes tiene que ser un número entero');
    if (f.mensaje.trim().length < 5) return setError('Escribí el mensaje que manda el bot cuando deriva a una persona');
    const paq = paquetes.filter((p) => p.trim()).map((p) => ({ respuestas: Number(p) }));
    if (paq.some((p) => !Number.isInteger(p.respuestas) || p.respuestas < 1)) return setError('Revisá las cantidades: números enteros mayores a 0');
    setGuardando(true);
    try {
      await sa.put('/ia/ajustes', { ia_tope_global_usd: tope, ia_respuestas_mes_default: cupo, ia_mensaje_derivacion: f.mensaje.trim(), ia_paquetes: paq });
      toast('Ajustes guardados');
      onGuardado();
    } catch (e) {
      setError(errorDe(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Card titulo="Ajustes globales">
      <div className="grid gap-4 sm:grid-cols-2 max-w-4xl">
        <Field label="Respuestas de IA por mes de cada CRM" ayuda="Se usa en los CRMs que no tienen un límite propio (pestaña IA de cada CRM).">
          <Input type="number" min="0" step="1" inputMode="numeric" value={f.cupo} onChange={(e) => setF({ ...f, cupo: e.target.value })} />
        </Field>
        <Field label="Tope global de gasto por mes (USD)" ayuda="Sumando todos los CRMs. Si se supera, te avisa y la IA de todos deriva a una persona. Vacío = sin tope.">
          <Input type="number" min="0" step="any" inputMode="decimal" value={f.tope} onChange={(e) => setF({ ...f, tope: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Mensaje cuando la IA no puede responder" ayuda="Lo manda el bot al cliente cuando se llega al límite, la IA está apagada o se superó el tope global. El lead queda asignado y marcado para atender.">
            <Textarea rows={2} className="font-sans" maxLength={500} value={f.mensaje} onChange={(e) => setF({ ...f, mensaje: e.target.value })} />
          </Field>
        </div>
        <div className="sm:col-span-2 space-y-2">
          <div className="text-sm font-medium text-slate-700">Cantidades sugeridas de respuestas extra (las ve el dueño al pedir más; las habilitás a mano)</div>
          {paquetes.map((p, i) => (
            <div key={i} className="flex gap-2 items-end">
              <Field label="Respuestas"><Input type="number" min="1" step="1" inputMode="numeric" value={p} onChange={(e) => setPaquetes(paquetes.map((x, j) => (j === i ? e.target.value : x)))} /></Field>
              <Button variante="fantasma" aria-label="Quitar cantidad" onClick={() => setPaquetes(paquetes.filter((_, j) => j !== i))}>Quitar</Button>
            </div>
          ))}
          {paquetes.length < 10 && <Button variante="secundario" onClick={() => setPaquetes([...paquetes, ''])}>+ Agregar cantidad</Button>}
        </div>
      </div>
      {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
      <div className="mt-4"><Button onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar ajustes'}</Button></div>
    </Card>
  );
}

interface FilaReporte {
  id: number; slug: string; nombre: string; estado: string; ia_activa: boolean;
  respuestas: number; cupo: number; extra: number; porcentaje: number | null; costo_usd: number; costo_por_respuesta_usd: number | null;
}

function Reporte() {
  const [mes, setMes] = useState(mesActual());
  const [d, setD] = useState<{ tenants: FilaReporte[]; totales: Totales } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(mes)) return;
    setCargando(true);
    setError('');
    sa.get('/ia/reporte', { params: { mes } })
      .then((r) => setD(r.data)).catch((e) => setError(errorDe(e))).finally(() => setCargando(false));
  }, [mes]);
  return (
    <Card titulo="Consumo y costo por CRM">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-end mb-3">
        <Field label="Mes"><Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></Field>
        {cargando && <span className="text-sm text-slate-500 pb-2">Cargando…</span>}
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {d && !d.tenants.length && <p className="text-sm text-slate-500">No hay CRMs activos.</p>}
      {d && d.tenants.length > 0 && (
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                <th className="py-2 px-4 sm:px-2">CRM</th><th className="px-2 text-right">Respuestas</th>
                <th className="px-2 text-right">Costo IA</th><th className="px-2 text-right">Por respuesta</th>
              </tr>
            </thead>
            <tbody>
              {d.tenants.map((t) => (
                <tr key={t.id} className="border-b last:border-0 hover:bg-slate-50 cursor-pointer" onClick={() => ir(`/t/${t.id}/ia`)}>
                  <td className="py-2 px-4 sm:px-2 font-medium text-slate-900">{t.nombre}<div className="text-xs text-slate-500">{t.slug}{t.ia_activa ? '' : ' · IA apagada'}</div></td>
                  <td className="px-2 text-right">{num(t.respuestas)} / {num(t.cupo)}<div className={`text-xs ${t.porcentaje !== null && t.porcentaje >= 100 ? 'text-red-700 font-semibold' : t.porcentaje !== null && t.porcentaje >= 80 ? 'text-amber-700' : 'text-slate-500'}`}>{t.porcentaje === null ? '' : `${t.porcentaje}%`}{t.extra ? ` · +${num(t.extra)} extra` : ''}</div></td>
                  <td className="px-2 text-right">{usd(t.costo_usd)}</td>
                  <td className="px-2 text-right">{usd(t.costo_por_respuesta_usd, 4)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold border-t">
                <td className="py-2 px-4 sm:px-2">Total</td>
                <td className="px-2 text-right">{num(d.totales.respuestas)}</td>
                <td className="px-2 text-right">{usd(d.totales.costo_usd)}</td>
                <td className="px-2 text-right">{usd(d.totales.costo_por_respuesta_usd, 4)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}
