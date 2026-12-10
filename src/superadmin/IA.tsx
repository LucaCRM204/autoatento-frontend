/**
 * Panel superadmin > IA: planes (cupo de respuestas y precio), ajustes globales
 * (tope de gasto, mensaje de derivación, paquetes extra, cotización), reporte
 * de consumo y costo por tenant y costo promedio real por respuesta.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Field, Input, Textarea, Aviso } from './ui';
import { toast, usd, plata } from './formato';
import { ir } from './nav';

export interface Plan { plan: string; nombre: string; precio_mensual: number; ia_respuestas_mes: number; conversaciones_mes?: number | null; usuarios_incluidos?: number | null; precio_usuario_extra?: number; producto?: string; profesionales_incluidos?: number | null; precio_profesional_extra?: number; prueba_dias?: number; por_usuario?: boolean; precio_usuario_volumen?: number | null; usuarios_volumen_desde?: number | null }
export interface Paquete { respuestas: number; precio: number }
interface Ajustes { ia_tope_global_usd: number | null; ia_mensaje_derivacion: string; ia_paquetes: Paquete[]; moneda: string; cotizacion_usd: number | null }
interface Totales { respuestas: number; costo_usd: number; costo_por_respuesta_usd: number | null; paga: number; costo_en_moneda: number | null; margen: number | null }
interface Global { mes: string; gastado_usd: number; respuestas: number; tope_usd: number | null; porcentaje: number | null; superado: boolean }
interface Promedio { respuestas: number; costo_usd: number; costo_por_respuesta_usd: number | null; por_modelo: { modelo: string; origen: string; respuestas: number; costo_usd: number; costo_por_respuesta_usd: number | null }[] }

const num = (n: number) => Number(n).toLocaleString('es-AR');

function mesActual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function IA() {
  const [d, setD] = useState<{ planes: Plan[]; ajustes: Ajustes; global: Global; promedio: Promedio } | null>(null);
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
        <p className="text-sm text-slate-500">Cupos por plan, tope global de gasto, paquetes extra y costos reales. Una "respuesta de IA" es una llamada al modelo (del bot de WhatsApp o del agente del CRM).</p>
      </div>
      <Resumen global={d.global} promedio={d.promedio} />
      <Planes planes={d.planes} moneda={d.ajustes.moneda} onGuardado={cargar} />
      <AjustesGlobales ajustes={d.ajustes} onGuardado={cargar} />
      <Reporte />
    </div>
  );
}

function Resumen({ global, promedio }: { global: Global; promedio: Promedio }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className={`bg-white rounded-xl border p-4 ${global.superado ? 'border-red-300' : 'border-slate-200'}`}>
        <div className="text-xs text-slate-500">Gasto de IA en {global.mes} (todos los tenants)</div>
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

function Planes({ planes, moneda, onGuardado }: { planes: Plan[]; moneda: string; onGuardado: () => void }) {
  return (
    <Card titulo="Planes">
      <p className="text-sm text-slate-500 mb-3">El cupo de respuestas de IA se reinicia cada mes. A un tenant le podés poner un cupo propio desde su pestaña IA.</p>
      {[['Sando Call (CRM y bot)', planes.filter((p) => p.producto !== 'atiendex')], ['Atiendex (turnos)', planes.filter((p) => p.producto === 'atiendex')]]
        .filter(([, ps]) => (ps as Plan[]).length).map(([titulo, ps]) => (
          <div key={titulo as string} className="mb-4">
            <h3 className="text-sm font-semibold text-slate-700 mb-2">{titulo as string}</h3>
            <div className="grid gap-3 md:grid-cols-3">
              {(ps as Plan[]).map((p) => <PlanForm key={p.plan} p={p} moneda={moneda} onGuardado={onGuardado} />)}
            </div>
          </div>
        ))}
    </Card>
  );
}

function PlanForm({ p, moneda, onGuardado }: { p: Plan; moneda: string; onGuardado: () => void }) {
  const [f, setF] = useState({ nombre: p.nombre, precio: String(p.precio_mensual), cupo: String(p.ia_respuestas_mes), incluidos: p.usuarios_incluidos == null ? '' : String(p.usuarios_incluidos), extra: String(p.precio_usuario_extra || 0), conv: p.conversaciones_mes == null ? '' : String(p.conversaciones_mes),
    prof: p.profesionales_incluidos == null ? '' : String(p.profesionales_incluidos), profExtra: String(p.precio_profesional_extra || 0), prueba: String(p.prueba_dias || 0),
    porUsuario: !!p.por_usuario, vol: p.precio_usuario_volumen == null ? '' : String(p.precio_usuario_volumen), desde: p.usuarios_volumen_desde == null ? '' : String(p.usuarios_volumen_desde) });
  const atx = p.producto === 'atiendex';
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const guardar = async () => {
    setError('');
    const precio = Number(f.precio);
    const cupo = Number(f.cupo);
    if (!f.nombre.trim()) return setError('Poné un nombre');
    if (!Number.isFinite(precio) || precio < 0) return setError('El precio tiene que ser un número positivo');
    if (!Number.isInteger(cupo) || cupo < 0) return setError('El cupo tiene que ser un número entero');
    const incluidos = f.incluidos.trim() === '' ? null : Number(f.incluidos);
    if (incluidos !== null && (!Number.isInteger(incluidos) || incluidos < 0)) return setError('Usuarios incluidos: un número entero (vacío = sin límite)');
    const extra = Number(f.extra || 0);
    const conv = f.conv.trim() === '' ? null : Number(f.conv);
    if (conv !== null && (!Number.isInteger(conv) || conv < 0)) return setError('Conversaciones: un número entero (vacío = sin bot)');
    if (!Number.isFinite(extra) || extra < 0) return setError('El precio por usuario extra tiene que ser un número positivo');
    const prof = f.prof.trim() === '' ? null : Number(f.prof);
    if (prof !== null && (!Number.isInteger(prof) || prof < 0)) return setError('Profesionales incluidos: un número entero (vacío = sin límite)');
    const profExtra = Number(f.profExtra || 0);
    if (!Number.isFinite(profExtra) || profExtra < 0) return setError('El precio por profesional extra tiene que ser un número positivo');
    const prueba = Number(f.prueba || 0);
    if (!Number.isInteger(prueba) || prueba < 0 || prueba > 365) return setError('Prueba gratis: días entre 0 y 365');
    const vol = f.vol.trim() === '' ? null : Number(f.vol);
    const desde = f.desde.trim() === '' ? null : Number(f.desde);
    if (f.porUsuario) {
      if (vol !== null && (!Number.isFinite(vol) || vol < 0)) return setError('Precio por volumen: un número positivo (vacío = sin precio por volumen)');
      if (desde !== null && (!Number.isInteger(desde) || desde < 2)) return setError('"Desde cuántos usuarios": un número entero de 2 o más');
      if ((vol === null) !== (desde === null)) return setError('Para el precio por volumen completá el precio y desde cuántos usuarios (o dejá los dos vacíos)');
    }
    const porUsuario = f.porUsuario ? { por_usuario: true, precio_usuario_volumen: vol, usuarios_volumen_desde: desde } : { por_usuario: false };
    setGuardando(true);
    try {
      await sa.put(`/ia/planes/${p.plan}`, { nombre: f.nombre.trim(), precio_mensual: precio, ia_respuestas_mes: cupo, conversaciones_mes: conv,
        ...(f.porUsuario ? {} : { usuarios_incluidos: incluidos, precio_usuario_extra: extra }), ...(atx ? {} : porUsuario),
        prueba_dias: prueba, ...(atx ? { profesionales_incluidos: prof, precio_profesional_extra: profExtra } : {}) });
      toast(`Plan ${f.nombre} guardado`);
      onGuardado();
    } catch (e) {
      setError(errorDe(e));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="rounded-lg border border-slate-200 p-3 space-y-3">
      <div className="text-xs font-mono text-slate-500">{p.plan}</div>
      <Field label="Nombre"><Input value={f.nombre} maxLength={60} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Field>
      {!atx && (
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-0.5" checked={f.porUsuario} onChange={(e) => setF({ ...f, porUsuario: e.target.checked })} />
          <span>Abono por usuario activo<span className="block text-xs text-slate-500">La cobranza mensual cobra usuarios activos × precio (mínimo 1).</span></span>
        </label>
      )}
      <Field label={f.porUsuario ? `Precio por usuario activo (${moneda}/mes)` : `Precio mensual (${moneda})`}><Input type="number" min="0" step="any" inputMode="decimal" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} /></Field>
      {f.porUsuario && <>
        <Field label={`Precio por usuario por volumen (${moneda}/mes)`} ayuda="Vacío = sin precio por volumen"><Input type="number" min="0" step="any" inputMode="decimal" value={f.vol} onChange={(e) => setF({ ...f, vol: e.target.value })} /></Field>
        <Field label="Desde cuántos usuarios activos" ayuda="Desde esa cantidad, todos los usuarios pasan al precio por volumen"><Input type="number" min="2" step="1" inputMode="numeric" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></Field>
      </>}
      <Field label="Conversaciones del bot por mes" ayuda="Vacío = el plan no trae bot"><Input type="number" min="0" step="1" inputMode="numeric" value={f.conv} onChange={(e) => setF({ ...f, conv: e.target.value })} /></Field>
      <Field label="Respuestas de IA por mes" ayuda="Tope interno del asistente del CRM"><Input type="number" min="0" step="1" inputMode="numeric" value={f.cupo} onChange={(e) => setF({ ...f, cupo: e.target.value })} /></Field>
      {!f.porUsuario && <>
        <Field label="Usuarios del CRM incluidos" ayuda="Vacío = sin límite"><Input type="number" min="0" step="1" inputMode="numeric" value={f.incluidos} onChange={(e) => setF({ ...f, incluidos: e.target.value })} /></Field>
        <Field label={`Precio por usuario extra (${moneda}/mes)`}><Input type="number" min="0" step="any" inputMode="decimal" value={f.extra} onChange={(e) => setF({ ...f, extra: e.target.value })} /></Field>
      </>}
      {atx && <>
        <Field label="Profesionales incluidos" ayuda="Vacío = sin límite"><Input type="number" min="0" step="1" inputMode="numeric" value={f.prof} onChange={(e) => setF({ ...f, prof: e.target.value })} /></Field>
        <Field label={`Precio por profesional extra (${moneda}/mes)`} ayuda="0 = el plan no deja pasarse del límite"><Input type="number" min="0" step="any" inputMode="decimal" value={f.profExtra} onChange={(e) => setF({ ...f, profExtra: e.target.value })} /></Field>
      </>}
      <Field label="Prueba gratis (días)" ayuda="0 = sin prueba. Se usa en las altas nuevas."><Input type="number" min="0" max="365" step="1" inputMode="numeric" value={f.prueba} onChange={(e) => setF({ ...f, prueba: e.target.value })} /></Field>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Button variante="secundario" className="w-full" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar plan'}</Button>
    </div>
  );
}

function AjustesGlobales({ ajustes, onGuardado }: { ajustes: Ajustes; onGuardado: () => void }) {
  const [f, setF] = useState({
    tope: ajustes.ia_tope_global_usd === null ? '' : String(ajustes.ia_tope_global_usd),
    mensaje: ajustes.ia_mensaje_derivacion,
    moneda: ajustes.moneda,
    cotizacion: ajustes.cotizacion_usd === null ? '' : String(ajustes.cotizacion_usd),
  });
  const [paquetes, setPaquetes] = useState<{ respuestas: string; precio: string }[]>(
    ajustes.ia_paquetes.map((p) => ({ respuestas: String(p.respuestas), precio: String(p.precio) })));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const guardar = async () => {
    setError('');
    const tope = f.tope.trim() === '' ? null : Number(f.tope);
    const cot = f.cotizacion.trim() === '' ? null : Number(f.cotizacion);
    if (tope !== null && (!Number.isFinite(tope) || tope < 0)) return setError('El tope global tiene que ser un monto en dólares (vacío = sin tope)');
    if (cot !== null && (!Number.isFinite(cot) || cot <= 0)) return setError('La cotización tiene que ser un número mayor a 0 (vacío = sin cotización)');
    if (f.mensaje.trim().length < 5) return setError('Escribí el mensaje que manda el bot cuando deriva a una persona');
    if (!/^[A-Za-z]{3}$/.test(f.moneda.trim())) return setError('La moneda es un código de 3 letras (ARS, USD...)');
    const paq = paquetes.filter((p) => p.respuestas.trim()).map((p) => ({ respuestas: Number(p.respuestas), precio: Number(p.precio || 0) }));
    if (paq.some((p) => !Number.isInteger(p.respuestas) || p.respuestas < 1 || !Number.isFinite(p.precio) || p.precio < 0)) {
      return setError('Revisá los paquetes: cantidad entera mayor a 0 y precio positivo');
    }
    setGuardando(true);
    try {
      await sa.put('/ia/ajustes', {
        ia_tope_global_usd: tope, cotizacion_usd: cot, ia_mensaje_derivacion: f.mensaje.trim(), moneda: f.moneda.trim().toUpperCase(), ia_paquetes: paq,
      });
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
        <Field label="Tope global de gasto por mes (USD)" ayuda="Sumando todos los tenants. Si se supera, te avisa y la IA de todos deriva a una persona. Vacío = sin tope.">
          <Input type="number" min="0" step="any" inputMode="decimal" value={f.tope} onChange={(e) => setF({ ...f, tope: e.target.value })} />
        </Field>
        <Field label="Cotización del dólar" ayuda={`Cuántos ${f.moneda || 'ARS'} vale 1 USD. Sirve para comparar el costo de IA contra lo que paga cada cliente.`}>
          <Input type="number" min="0" step="any" inputMode="decimal" value={f.cotizacion} onChange={(e) => setF({ ...f, cotizacion: e.target.value })} />
        </Field>
        <Field label="Moneda de facturación" ayuda="Código de 3 letras"><Input value={f.moneda} maxLength={3} onChange={(e) => setF({ ...f, moneda: e.target.value })} /></Field>
        <div className="sm:col-span-2">
          <Field label="Mensaje cuando la IA no puede responder" ayuda="Lo manda el bot al cliente cuando se agota el cupo, la IA está apagada o se superó el tope global. El lead queda asignado y marcado para atender.">
            <Textarea rows={2} className="font-sans" maxLength={500} value={f.mensaje} onChange={(e) => setF({ ...f, mensaje: e.target.value })} />
          </Field>
        </div>
        <div className="sm:col-span-2 space-y-2">
          <div className="text-sm font-medium text-slate-700">Paquetes extra (los ve el dueño al pedir más respuestas; los habilitás a mano)</div>
          {paquetes.map((p, i) => (
            <div key={i} className="flex gap-2 items-end">
              <Field label="Respuestas"><Input type="number" min="1" step="1" inputMode="numeric" value={p.respuestas} onChange={(e) => setPaquetes(paquetes.map((x, j) => (j === i ? { ...x, respuestas: e.target.value } : x)))} /></Field>
              <Field label={`Precio (${f.moneda || 'ARS'})`}><Input type="number" min="0" step="any" inputMode="decimal" value={p.precio} onChange={(e) => setPaquetes(paquetes.map((x, j) => (j === i ? { ...x, precio: e.target.value } : x)))} /></Field>
              <Button variante="fantasma" aria-label="Quitar paquete" onClick={() => setPaquetes(paquetes.filter((_, j) => j !== i))}>Quitar</Button>
            </div>
          ))}
          {paquetes.length < 10 && <Button variante="secundario" onClick={() => setPaquetes([...paquetes, { respuestas: '', precio: '' }])}>+ Agregar paquete</Button>}
        </div>
      </div>
      {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
      <div className="mt-4"><Button onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar ajustes'}</Button></div>
    </Card>
  );
}

interface FilaReporte {
  id: number; slug: string; nombre: string; plan_nombre: string; estado: string; ia_activa: boolean;
  respuestas: number; cupo: number; extra: number; porcentaje: number | null; costo_usd: number; costo_por_respuesta_usd: number | null;
  paga: number; paga_plan: number; paga_extra: number; costo_en_moneda: number | null; margen: number | null;
}

function Reporte() {
  const [mes, setMes] = useState(mesActual());
  const [d, setD] = useState<{ moneda: string; cotizacion_usd: number | null; tenants: FilaReporte[]; totales: Totales } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(mes)) return;
    setCargando(true);
    setError('');
    sa.get('/ia/reporte', { params: { mes } })
      .then((r) => setD(r.data)).catch((e) => setError(errorDe(e))).finally(() => setCargando(false));
  }, [mes]);
  const m = d?.moneda || 'ARS';
  return (
    <Card titulo="Consumo y costo por tenant">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-end mb-3">
        <Field label="Mes"><Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></Field>
        {cargando && <span className="text-sm text-slate-500 pb-2">Cargando…</span>}
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {d && !d.cotizacion_usd && <div className="mb-3"><Aviso>Cargá la cotización del dólar en Ajustes globales para ver el costo en {m} y el margen.</Aviso></div>}
      {d && !d.tenants.length && <p className="text-sm text-slate-500">No hay tenants activos.</p>}
      {d && d.tenants.length > 0 && (
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                <th className="py-2 px-4 sm:px-2">Tenant</th><th className="px-2">Plan</th><th className="px-2 text-right">Respuestas</th>
                <th className="px-2 text-right">Costo IA</th><th className="px-2 text-right">Por respuesta</th><th className="px-2 text-right">Paga</th>
                <th className="px-2 text-right">Costo en {m}</th><th className="px-2 text-right">Margen</th>
              </tr>
            </thead>
            <tbody>
              {d.tenants.map((t) => (
                <tr key={t.id} className="border-b last:border-0 hover:bg-slate-50 cursor-pointer" onClick={() => ir(`/t/${t.id}/ia`)}>
                  <td className="py-2 px-4 sm:px-2 font-medium text-slate-900">{t.nombre}<div className="text-xs text-slate-500">{t.slug}{t.ia_activa ? '' : ' · IA apagada'}</div></td>
                  <td className="px-2">{t.plan_nombre}</td>
                  <td className="px-2 text-right">{num(t.respuestas)} / {num(t.cupo)}<div className={`text-xs ${t.porcentaje !== null && t.porcentaje >= 100 ? 'text-red-700 font-semibold' : t.porcentaje !== null && t.porcentaje >= 80 ? 'text-amber-700' : 'text-slate-500'}`}>{t.porcentaje === null ? '' : `${t.porcentaje}%`}{t.extra ? ` · +${num(t.extra)} extra` : ''}</div></td>
                  <td className="px-2 text-right">{usd(t.costo_usd)}</td>
                  <td className="px-2 text-right">{usd(t.costo_por_respuesta_usd, 4)}</td>
                  <td className="px-2 text-right">{plata(t.paga, m)}{t.paga_extra ? <div className="text-xs text-slate-500">incl. {plata(t.paga_extra, m)} extra</div> : null}</td>
                  <td className="px-2 text-right">{plata(t.costo_en_moneda, m)}</td>
                  <td className={`px-2 text-right font-semibold ${t.margen !== null && t.margen < 0 ? 'text-red-700' : ''}`}>{plata(t.margen, m)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold border-t">
                <td className="py-2 px-4 sm:px-2" colSpan={2}>Total</td>
                <td className="px-2 text-right">{num(d.totales.respuestas)}</td>
                <td className="px-2 text-right">{usd(d.totales.costo_usd)}</td>
                <td className="px-2 text-right">{usd(d.totales.costo_por_respuesta_usd, 4)}</td>
                <td className="px-2 text-right">{plata(d.totales.paga, m)}</td>
                <td className="px-2 text-right">{plata(d.totales.costo_en_moneda, m)}</td>
                <td className="px-2 text-right">{plata(d.totales.margen, m)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}
