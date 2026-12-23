/**
 * Scoring de ventas (módulo "scoring"): venta -> autorización del supervisor -> scoring -> pagos.
 * Los botones salen de los permisos del rol (GET /api/scoring/permisos); el backend valida todo igual.
 * En tiempo real: se recarga con cada aviso "scoring:actualizado" (prop `tick`).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Inbox, MessageSquare, Plus, Search, Send, Trash2, Upload, X, XCircle } from 'lucide-react';
import { api } from '../api';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';

type Venta = {
  id: number; lead_id: number; estado: string; fecha_venta: string | null; tipo_venta: string | null;
  vendedor_id: number | null; supervisor_id: number | null; scoring_user_id: number | null;
  cliente: string | null; telefono: string | null; modelo: string | null; vendedor: string | null; supervisor: string | null;
  scoring_user: string | null; cobranza_user: string | null; pv: string | null; medio_pago: string | null;
  monto_total: string | number | null; monto_seña: string | number | null; pdf_url: string | null;
  notas_vendedor: string | null; notas_scoring: string | null; notas_cobranza: string | null; motivo_rechazo: string | null;
  created_at: string;
};
type Nota = { id: number; tipo: string; estado_anterior: string | null; estado_nuevo: string | null; mensaje: string | null; usuario_nombre: string | null; created_at: string };
type Mensaje = { id: number; remitente_id: number | null; remitente_nombre: string | null; remitente_rol: string | null; mensaje: string; tipo: string | null; created_at: string };
type Permisos = { cargar: boolean; autorizar: boolean; tomar: boolean; jefe: boolean; eliminar: boolean; pagos: boolean };
type LeadMin = { id: number; nombre: string; telefono?: string; modelo?: string; vendedor?: string | null; assigned_to?: number | null };
type Alerta = { id: number; venta_id: number; tipo: string; mensaje: string; lead_nombre: string | null; created_at: string };

const ESTADOS_VENTA: Record<string, { label: string; cls: string }> = {
  pendiente_supervisor: { label: 'Por autorizar', cls: 'bg-amber-100 text-amber-800' },
  ingresada: { label: 'Ingresada', cls: 'bg-sky-100 text-sky-800' },
  asignada: { label: 'Tomada', cls: 'bg-indigo-100 text-indigo-800' },
  en_proceso: { label: 'En proceso', cls: 'bg-blue-100 text-blue-800' },
  observada: { label: 'Observada', cls: 'bg-orange-100 text-orange-800' },
  rechazada: { label: 'Rechazada', cls: 'bg-red-100 text-red-800' },
  pendiente_pago: { label: 'Pendiente de pago', cls: 'bg-violet-100 text-violet-800' },
  'seña': { label: 'Seña', cls: 'bg-teal-100 text-teal-800' },
  finalizada: { label: 'Finalizada', cls: 'bg-emerald-100 text-emerald-800' },
  cargada_concesionario: { label: 'Cargada al concesionario', cls: 'bg-green-200 text-green-900' },
};
const TIPOS_VENTA = [{ v: 'plan', l: 'Plan de ahorro' }, { v: 'adjudicado', l: 'Adjudicado' }, { v: 'convencional', l: 'Convencional' }];
const MEDIOS = [{ v: 'efectivo', l: 'Efectivo' }, { v: 'transferencia', l: 'Transferencia' }, { v: 'tarjeta_credito', l: 'Tarjeta de crédito' }, { v: 'visa_web', l: 'Visa web' }];
const ESTADOS_SCORING = ['asignada', 'en_proceso', 'observada', 'rechazada', 'pendiente_pago'];
const ESTADOS_PAGOS = ['seña', 'finalizada', 'cargada_concesionario'];

const fechaCorta = (s: string | null) => (s ? new Date(s.length <= 10 ? `${s}T12:00:00` : s).toLocaleDateString('es-AR') : '—');
const fechaHora = (s: string) => new Date(s).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const pesos = (v: string | number | null) => (v === null || v === '' ? '—' : Number(v).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }));
const etiqueta = (e: string) => ESTADOS_VENTA[e]?.label || e;

function Chip({ estado }: { estado: string }) {
  const c = ESTADOS_VENTA[estado];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${c?.cls || 'bg-slate-100 text-slate-700'}`}>{etiqueta(estado)}</span>;
}

/** Abre el PDF/foto: los subidos acá van con sesión; los links viejos (Cloudinary) se abren directo. */
async function abrirArchivo(url: string) {
  if (/^https?:\/\//i.test(url)) { window.open(url, '_blank', 'noopener'); return; }
  const ventana = window.open('', '_blank');
  try {
    const r = await api.get(url.replace(/^\/api/, ''), { responseType: 'blob' });
    const obj = URL.createObjectURL(r.data as Blob);
    if (ventana) ventana.location.href = obj; else window.open(obj, '_blank');
    setTimeout(() => URL.revokeObjectURL(obj), 60_000);
  } catch (e) {
    ventana?.close();
    avisar(mensajeDeError(e, 'No se pudo abrir el archivo'), 'error');
  }
}

function Modal({ titulo, onClose, children, ancho = 'max-w-lg' }: { titulo: string; onClose: () => void; children: React.ReactNode; ancho?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label={titulo} onClick={onClose}>
      <div className={`max-h-[92vh] w-full ${ancho} overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 flex items-center justify-between border-b bg-white px-4 py-3">
          <h3 className="font-semibold text-slate-800">{titulo}</h3>
          <button onClick={onClose} aria-label="Cerrar" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

const inputCls = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50';

// ─────────────────────────────────────────────────────────────
// Cargar venta
// ─────────────────────────────────────────────────────────────
function NuevaVenta({ leads, leadInicial, onClose, onOk }: { leads: LeadMin[]; leadInicial?: number | null; onClose: () => void; onOk: () => void }) {
  const [buscar, setBuscar] = useState('');
  const [leadId, setLeadId] = useState<number | ''>(leadInicial || '');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [tipo, setTipo] = useState('');
  const [notas, setNotas] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const filtrados = useMemo(() => {
    const t = buscar.trim().toLowerCase();
    return leads.filter((l) => !t || l.nombre?.toLowerCase().includes(t) || String(l.telefono || '').includes(t) || String(l.id) === t).slice(0, 50);
  }, [buscar, leads]);
  const elegido = leads.find((l) => l.id === leadId);
  const enviar = async () => {
    if (!leadId || !fecha) return;
    if (archivo && archivo.size > 10 * 1024 * 1024) { avisar('El archivo pesa más de 10 MB', 'error'); return; }
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.append('lead_id', String(leadId));
      fd.append('fecha_venta', fecha);
      if (tipo) fd.append('tipo_venta', tipo);
      if (notas.trim()) fd.append('notas_vendedor', notas.trim());
      if (archivo) fd.append('pdf', archivo);
      await api.post('/scoring', fd);
      avisar('Venta cargada: queda esperando la autorización', 'ok');
      onOk();
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo cargar la venta'), 'error');
    } finally { setEnviando(false); }
  };
  return (
    <Modal titulo="Cargar venta" onClose={onClose}>
      <div className="space-y-3">
        {elegido ? (
          <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-2 text-sm">
            <span><b>{elegido.nombre}</b>{elegido.modelo ? ` · ${elegido.modelo}` : ''}</span>
            {!leadInicial && <button className="text-blue-700 underline" onClick={() => setLeadId('')}>Cambiar</button>}
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="sc-buscar">Cliente</label>
            <input id="sc-buscar" className={inputCls} placeholder="Buscá por nombre, teléfono o #" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
            <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border">
              {filtrados.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No hay leads que coincidan</li>}
              {filtrados.map((l) => (
                <li key={l.id}><button className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => setLeadId(l.id)}>
                  {l.nombre} <span className="text-slate-400">· {l.telefono || ''} {l.vendedor ? `· ${l.vendedor}` : ''}</span>
                </button></li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="sc-fecha">Fecha de la venta</label>
            <input id="sc-fecha" type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="sc-tipo">Tipo de venta</label>
            <select id="sc-tipo" className={inputCls} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">Sin especificar</option>
              {TIPOS_VENTA.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="sc-archivo">Documentación (PDF o foto, hasta 10 MB)</label>
          <input id="sc-archivo" type="file" accept=".pdf,image/*" className="block w-full text-sm" onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="sc-notas">Notas para el supervisor y scoring</label>
          <textarea id="sc-notas" rows={3} className={inputCls} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </div>
        <div className="flex gap-2 pt-1">
          <button className={`${btn} flex-1 border`} onClick={onClose}>Cancelar</button>
          <button className={`${btn} flex-1 bg-blue-600 text-white hover:bg-blue-700`} disabled={!leadId || !fecha || enviando} onClick={enviar}>
            <Send size={15} /> {enviando ? 'Cargando…' : 'Cargar venta'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────
// Detalle de la venta, con las acciones que corresponden
// ─────────────────────────────────────────────────────────────
function Detalle({ id, yoId, p, transiciones, onClose, onCambio }: {
  id: number; yoId: number; p: Permisos; transiciones: Record<string, string[]>; onClose: () => void; onCambio: () => void;
}) {
  const [venta, setVenta] = useState<Venta | null>(null);
  const [notas, setNotas] = useState<Nota[]>([]);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [tab, setTab] = useState<'datos' | 'mensajes' | 'historial'>('datos');
  const [ocupado, setOcupado] = useState(false);
  const [accion, setAccion] = useState<'' | 'autorizar' | 'rechazar' | 'estado' | 'montos' | 'resubir'>('');
  const [f, setF] = useState<Record<string, string>>({});
  const [archivo, setArchivo] = useState<File | null>(null);
  const [texto, setTexto] = useState('');

  const cargar = useCallback(async () => {
    try {
      const r = await api.get(`/scoring/${id}`);
      setVenta(r.data.venta); setNotas(r.data.notas || []); setMensajes(r.data.mensajes || []);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo abrir la venta'), 'error');
      onClose();
    }
  }, [id, onClose]);
  useEffect(() => { cargar(); }, [cargar]);

  const hacer = async (fn: () => Promise<unknown>, ok: string) => {
    setOcupado(true);
    try { await fn(); avisar(ok, 'ok'); setAccion(''); setF({}); setArchivo(null); await cargar(); onCambio(); }
    catch (e) { avisar(mensajeDeError(e), 'error'); }
    finally { setOcupado(false); }
  };

  if (!venta) return <Modal titulo={`Venta #${id}`} onClose={onClose}><p className="text-sm text-slate-500">Cargando…</p></Modal>;

  // Sin nadie a cargo (la tomó alguien que no está en este CRM): la puede seguir cualquiera de scoring
  const mia = venta.scoring_user_id === yoId || (!venta.scoring_user_id && !['pendiente_supervisor', 'ingresada'].includes(venta.estado));
  const propia = venta.vendedor_id === yoId || venta.supervisor_id === yoId;
  const opciones = (p.jefe ? Object.keys(ESTADOS_VENTA).filter((e) => e !== venta.estado) : (transiciones[venta.estado] || []))
    .filter((e) => p.jefe || (ESTADOS_SCORING.includes(e) && p.tomar && mia) || (ESTADOS_PAGOS.includes(e) && p.pagos));
  const puedeAutorizar = p.autorizar && venta.estado === 'pendiente_supervisor';
  const puedeTomar = (p.tomar || p.jefe) && venta.estado === 'ingresada' && (!venta.scoring_user_id || mia);
  const puedeResubir = (propia || p.jefe || p.autorizar) && ['observada', 'rechazada', 'pendiente_supervisor'].includes(venta.estado);
  const puedeMontos = p.pagos && ['pendiente_pago', 'seña', 'finalizada'].includes(venta.estado);

  const enviarMensaje = (tipo?: string) => texto.trim() && hacer(async () => {
    await api.post(`/scoring/${id}/mensajes`, { mensaje: texto.trim(), tipo });
    setTexto('');
  }, tipo === 'resuelto' ? 'Corrección enviada' : 'Mensaje enviado');

  return (
    <Modal titulo={`Venta #${venta.id} · ${venta.cliente || ''}`} onClose={onClose} ancho="max-w-2xl">
      <div className="mb-3 flex flex-wrap items-center gap-2"><Chip estado={venta.estado} />
        {venta.pdf_url && <button className={`${btn} border py-1`} onClick={() => abrirArchivo(venta.pdf_url as string)}><FileText size={14} /> Ver documentación</button>}
      </div>
      <div className="mb-3 flex gap-1 border-b text-sm">
        {(['datos', 'mensajes', 'historial'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-3 py-2 capitalize ${tab === t ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-slate-500'}`}>
            {t === 'mensajes' ? `Mensajes (${mensajes.length})` : t}
          </button>
        ))}
      </div>

      {tab === 'datos' && (
        <div className="space-y-3 text-sm">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {[
              ['Cliente', venta.cliente], ['Teléfono', venta.telefono], ['Modelo', venta.modelo],
              ['Fecha de venta', fechaCorta(venta.fecha_venta)], ['Tipo', TIPOS_VENTA.find((t) => t.v === venta.tipo_venta)?.l || venta.tipo_venta],
              ['Vendedor', venta.vendedor], ['Supervisor', venta.supervisor], ['Scoring', venta.scoring_user], ['Pagos', venta.cobranza_user],
              ['PV', venta.pv], ['Medio de pago', MEDIOS.find((m) => m.v === venta.medio_pago)?.l || venta.medio_pago],
              ['Monto total', pesos(venta.monto_total)], ['Seña', pesos(venta.monto_seña)],
            ].map(([k, v]) => (
              <div key={k as string}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium text-slate-800">{v || '—'}</dd></div>
            ))}
          </dl>
          {venta.notas_vendedor && <div><p className="text-xs text-slate-500">Notas del vendedor</p><p className="whitespace-pre-wrap">{venta.notas_vendedor}</p></div>}
          {venta.motivo_rechazo && <div className="rounded-lg bg-red-50 p-2 text-red-800"><b>Motivo del rechazo:</b> {venta.motivo_rechazo}</div>}
          {venta.notas_scoring && <div><p className="text-xs text-slate-500">Notas de scoring</p><p className="whitespace-pre-wrap text-slate-700">{venta.notas_scoring.trim()}</p></div>}
          {venta.notas_cobranza && <div><p className="text-xs text-slate-500">Notas de pagos</p><p className="whitespace-pre-wrap text-slate-700">{venta.notas_cobranza.trim()}</p></div>}

          {/* Acciones */}
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {puedeAutorizar && <button className={`${btn} bg-emerald-600 text-white`} onClick={() => setAccion('autorizar')}><CheckCircle2 size={15} /> Autorizar</button>}
            {puedeAutorizar && <button className={`${btn} bg-red-600 text-white`} onClick={() => setAccion('rechazar')}><XCircle size={15} /> Rechazar</button>}
            {puedeTomar && <button className={`${btn} bg-indigo-600 text-white`} disabled={ocupado} onClick={() => hacer(() => api.post(`/scoring/${id}/tomar`), 'Venta tomada')}>Tomar venta</button>}
            {opciones.length > 0 && <button className={`${btn} bg-blue-600 text-white`} onClick={() => setAccion('estado')}>Cambiar estado</button>}
            {puedeMontos && <button className={`${btn} border`} onClick={() => { setF({ monto_total: String(venta.monto_total ?? ''), monto_seña: String(venta.monto_seña ?? '') }); setAccion('montos'); }}>Montos</button>}
            {puedeResubir && <button className={`${btn} border`} onClick={() => setAccion('resubir')}><Upload size={15} /> Corregir documentación</button>}
            {p.eliminar && <button className={`${btn} border border-red-200 text-red-700`} disabled={ocupado} onClick={async () => {
              if (await confirmar({ titulo: 'Eliminar venta', texto: `Se borra la venta #${venta.id} con su historial y mensajes. No se puede deshacer.`, confirmarTexto: 'Eliminar', peligro: true })) {
                await hacer(() => api.delete(`/scoring/${id}`), 'Venta eliminada'); onClose();
              }
            }}><Trash2 size={15} /> Eliminar</button>}
          </div>

          {accion === 'autorizar' && (
            <div className="space-y-2 rounded-lg border p-3">
              <input aria-label="PV" className={inputCls} placeholder="PV / número de solicitud" value={f.pv || ''} onChange={(e) => setF({ ...f, pv: e.target.value })} />
              <select aria-label="Medio de pago" className={inputCls} value={f.medio_pago || ''} onChange={(e) => setF({ ...f, medio_pago: e.target.value })}>
                <option value="">Medio de pago…</option>{MEDIOS.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
              </select>
              <button className={`${btn} w-full bg-emerald-600 text-white`} disabled={ocupado || !f.pv?.trim() || !f.medio_pago}
                onClick={() => hacer(() => api.post(`/scoring/${id}/autorizar`, { pv: f.pv, medio_pago: f.medio_pago }), 'Venta autorizada')}>Confirmar autorización</button>
            </div>
          )}
          {accion === 'rechazar' && (
            <div className="space-y-2 rounded-lg border p-3">
              <textarea aria-label="Motivo del rechazo" rows={2} className={inputCls} placeholder="Motivo del rechazo (lo ve el vendedor)" value={f.motivo || ''} onChange={(e) => setF({ ...f, motivo: e.target.value })} />
              <p className="text-xs text-slate-500">El lead pasa a “Rechazado por supervisor” y solo quien maneja el scoring lo puede reactivar.</p>
              <button className={`${btn} w-full bg-red-600 text-white`} disabled={ocupado || !f.motivo?.trim()}
                onClick={() => hacer(() => api.post(`/scoring/${id}/rechazar-supervisor`, { motivo: f.motivo }), 'Venta rechazada')}>Confirmar rechazo</button>
            </div>
          )}
          {accion === 'estado' && (
            <div className="space-y-2 rounded-lg border p-3">
              <select aria-label="Nuevo estado" className={inputCls} value={f.nuevo_estado || ''} onChange={(e) => setF({ ...f, nuevo_estado: e.target.value })}>
                <option value="">Nuevo estado…</option>{opciones.map((e) => <option key={e} value={e}>{etiqueta(e)}</option>)}
              </select>
              {f.nuevo_estado === 'rechazada'
                ? <textarea aria-label="Motivo del rechazo" rows={2} className={inputCls} placeholder="Motivo del rechazo (obligatorio)" value={f.motivo_rechazo || ''} onChange={(e) => setF({ ...f, motivo_rechazo: e.target.value })} />
                : <textarea aria-label="Notas" rows={2} className={inputCls} placeholder={f.nuevo_estado === 'observada' ? 'Qué hay que corregir (obligatorio, le llega al vendedor y al supervisor)' : 'Notas (opcional)'} value={f.notas || ''} onChange={(e) => setF({ ...f, notas: e.target.value })} />}
              <button className={`${btn} w-full bg-blue-600 text-white`}
                disabled={ocupado || !f.nuevo_estado || (f.nuevo_estado === 'rechazada' && !f.motivo_rechazo?.trim()) || (f.nuevo_estado === 'observada' && !f.notas?.trim())}
                onClick={() => hacer(() => api.put(`/scoring/${id}/estado`, { nuevo_estado: f.nuevo_estado, notas: f.notas || undefined, motivo_rechazo: f.motivo_rechazo || undefined }), 'Estado actualizado')}>Guardar</button>
            </div>
          )}
          {accion === 'montos' && (
            <div className="space-y-2 rounded-lg border p-3">
              <div className="grid grid-cols-2 gap-2">
                <input aria-label="Monto total" type="number" min={0} className={inputCls} placeholder="Monto total" value={f.monto_total || ''} onChange={(e) => setF({ ...f, monto_total: e.target.value })} />
                <input aria-label="Seña" type="number" min={0} className={inputCls} placeholder="Seña" value={f.monto_seña || ''} onChange={(e) => setF({ ...f, monto_seña: e.target.value })} />
              </div>
              <input aria-label="Nota de pagos" className={inputCls} placeholder="Nota (opcional)" value={f.notas_cobranza || ''} onChange={(e) => setF({ ...f, notas_cobranza: e.target.value })} />
              <button className={`${btn} w-full bg-blue-600 text-white`} disabled={ocupado}
                onClick={() => hacer(() => api.put(`/scoring/${id}/montos`, { monto_total: f.monto_total, monto_seña: f.monto_seña, notas_cobranza: f.notas_cobranza }), 'Montos guardados')}>Guardar montos</button>
            </div>
          )}
          {accion === 'resubir' && (
            <div className="space-y-2 rounded-lg border p-3">
              <input aria-label="Documentación corregida" type="file" accept=".pdf,image/*" className="block w-full text-sm" onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
              <button className={`${btn} w-full bg-blue-600 text-white`} disabled={ocupado || !archivo}
                onClick={() => hacer(async () => { const fd = new FormData(); fd.append('pdf', archivo as File); await api.post(`/scoring/${id}/resubir-pdf`, fd); }, 'Documentación actualizada')}>Subir</button>
            </div>
          )}
        </div>
      )}

      {tab === 'mensajes' && (
        <div className="space-y-3">
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {mensajes.length === 0 && <p className="text-sm text-slate-500">Todavía no hay mensajes en esta venta.</p>}
            {mensajes.map((m) => (
              <div key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.remitente_id === yoId ? 'ml-auto bg-blue-50' : 'bg-slate-100'}`}>
                <p className="text-xs text-slate-500">{m.remitente_nombre || 'Sistema'}{m.remitente_rol ? ` · ${m.remitente_rol}` : ''} · {fechaHora(m.created_at)}{m.tipo === 'observacion' ? ' · observación' : ''}</p>
                <p className="whitespace-pre-wrap">{m.mensaje}</p>
              </div>
            ))}
          </div>
          <textarea aria-label="Mensaje" rows={2} className={inputCls} placeholder="Escribí un mensaje…" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button className={`${btn} bg-blue-600 text-white`} disabled={ocupado || !texto.trim()} onClick={() => enviarMensaje()}><Send size={15} /> Enviar</button>
            {venta.estado === 'observada' && propia && (
              <button className={`${btn} bg-emerald-600 text-white`} disabled={ocupado || !texto.trim()} onClick={() => enviarMensaje('resuelto')}>Enviar como corregido</button>
            )}
          </div>
        </div>
      )}

      {tab === 'historial' && (
        <ol className="space-y-2 text-sm">
          {notas.map((n) => (
            <li key={n.id} className="border-l-2 border-slate-200 pl-3">
              <p className="text-xs text-slate-500">{fechaHora(n.created_at)} · {n.usuario_nombre || 'Sistema'}</p>
              {n.estado_nuevo && <p>{n.estado_anterior ? `${etiqueta(n.estado_anterior)} → ` : ''}<b>{etiqueta(n.estado_nuevo)}</b></p>}
              {n.mensaje && <p className="whitespace-pre-wrap text-slate-700">{n.mensaje}</p>}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────
// Pantalla
// ─────────────────────────────────────────────────────────────
export default function Scoring({ yoId, leads, tick = 0, leadParaCargar = null, onLeadCargado }: {
  yoId: number; leads: LeadMin[]; tick?: number; leadParaCargar?: number | null; onLeadCargado?: () => void;
}) {
  const [p, setP] = useState<Permisos | null>(null);
  const [transiciones, setTransiciones] = useState<Record<string, string[]>>({});
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [estado, setEstado] = useState('');
  const [mes, setMes] = useState('');
  const [q, setQ] = useState('');
  const [abierta, setAbierta] = useState<number | null>(null);
  const [nueva, setNueva] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [rp, rv, ra] = await Promise.all([api.get('/scoring/permisos'), api.get('/scoring'), api.get('/scoring/alertas/mis-alertas')]);
      setP(rp.data.puede); setTransiciones(rp.data.transiciones || {});
      setVentas(rv.data.ventas || []); setAlertas(ra.data.alertas || []);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo cargar el scoring'), 'error');
    } finally { setCargando(false); }
  }, []);
  useEffect(() => { cargar(); }, [cargar, tick]);
  useEffect(() => { if (leadParaCargar) setNueva(true); }, [leadParaCargar]);

  const filtradas = useMemo(() => ventas.filter((v) => {
    if (estado && v.estado !== estado) return false;
    if (mes && !(v.fecha_venta || v.created_at || '').startsWith(mes)) return false;
    const t = q.trim().toLowerCase();
    if (t && !(`${v.cliente || ''} ${v.telefono || ''} ${v.pv || ''} ${v.vendedor || ''} #${v.id}`.toLowerCase().includes(t))) return false;
    return true;
  }), [ventas, estado, mes, q]);
  const conteo = useMemo(() => ventas.reduce<Record<string, number>>((a, v) => { a[v.estado] = (a[v.estado] || 0) + 1; return a; }, {}), [ventas]);

  const leerAlerta = async (a: Alerta) => {
    setAbierta(a.venta_id);
    await api.post(`/scoring/alertas/${a.id}/leer`).catch(() => {});
    setAlertas((x) => x.filter((y) => y.id !== a.id));
  };

  if (cargando) return <div className="p-6 text-sm text-slate-500">Cargando scoring…</div>;

  return (
    <div className="space-y-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-slate-800">Scoring de ventas</h2>
          <p className="text-sm text-slate-500">Venta → autorización → scoring → pagos</p>
        </div>
        {p?.cargar && <button className={`${btn} bg-blue-600 text-white hover:bg-blue-700`} onClick={() => setNueva(true)}><Plus size={16} /> Cargar venta</button>}
      </div>

      {alertas.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-amber-900"><AlertCircle size={16} /> Para revisar ({alertas.length})</p>
          <ul className="space-y-1">
            {alertas.slice(0, 6).map((a) => (
              <li key={a.id}><button className="w-full text-left text-sm text-amber-900 hover:underline" onClick={() => leerAlerta(a)}>
                {a.mensaje} <span className="text-amber-700">· {fechaHora(a.created_at)}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setEstado('')} className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs ${!estado ? 'border-blue-600 bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>Todas ({ventas.length})</button>
        {Object.keys(ESTADOS_VENTA).filter((e) => conteo[e]).map((e) => (
          <button key={e} onClick={() => setEstado(e === estado ? '' : e)} className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs ${estado === e ? 'border-blue-600 bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>
            {etiqueta(e)} ({conteo[e]})
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input aria-label="Buscar ventas" className={`${inputCls} pl-9`} placeholder="Buscar por cliente, teléfono, PV, vendedor o #" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <input aria-label="Mes" type="month" className={`${inputCls} sm:w-44`} value={mes} onChange={(e) => setMes(e.target.value)} />
      </div>

      {filtradas.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-slate-500">
          <Inbox className="mx-auto mb-2 text-slate-300" size={32} />
          {ventas.length === 0 ? (p?.cargar ? 'Todavía no hay ventas. Cargá la primera con “Cargar venta”.' : 'No hay ventas para mostrar.') : 'Ninguna venta coincide con los filtros.'}
        </div>
      ) : (
        <>
          {/* Celular: tarjetas */}
          <ul className="space-y-2 md:hidden">
            {filtradas.map((v) => (
              <li key={v.id}><button className="w-full rounded-xl border bg-white p-3 text-left shadow-sm" onClick={() => setAbierta(v.id)}>
                <div className="flex items-start justify-between gap-2"><span className="font-medium text-slate-800">{v.cliente || `Lead #${v.lead_id}`}</span><Chip estado={v.estado} /></div>
                <p className="mt-1 text-xs text-slate-500">#{v.id} · {fechaCorta(v.fecha_venta)} · {v.vendedor || '—'}{v.scoring_user ? ` · scoring: ${v.scoring_user}` : ''}</p>
              </button></li>
            ))}
          </ul>
          {/* Computadora: tabla */}
          <div className="hidden overflow-x-auto rounded-xl border bg-white md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Cliente</th><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Vendedor</th><th className="px-3 py-2">Supervisor</th><th className="px-3 py-2">Scoring</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2"></th></tr>
              </thead>
              <tbody>
                {filtradas.map((v) => (
                  <tr key={v.id} className="cursor-pointer border-t hover:bg-slate-50" onClick={() => setAbierta(v.id)}>
                    <td className="px-3 py-2 text-slate-500">{v.id}</td>
                    <td className="px-3 py-2 font-medium text-slate-800">{v.cliente || `Lead #${v.lead_id}`}<span className="block text-xs font-normal text-slate-500">{v.modelo || ''}</span></td>
                    <td className="px-3 py-2">{fechaCorta(v.fecha_venta)}</td>
                    <td className="px-3 py-2">{v.vendedor || '—'}</td>
                    <td className="px-3 py-2">{v.supervisor || '—'}</td>
                    <td className="px-3 py-2">{v.scoring_user || '—'}</td>
                    <td className="px-3 py-2"><Chip estado={v.estado} /></td>
                    <td className="px-3 py-2 text-right"><MessageSquare size={15} className="inline text-slate-400" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {nueva && p?.cargar && (
        <NuevaVenta leads={leads} leadInicial={leadParaCargar} onClose={() => { setNueva(false); onLeadCargado?.(); }}
          onOk={() => { setNueva(false); onLeadCargado?.(); cargar(); }} />
      )}
      {abierta && p && <Detalle id={abierta} yoId={yoId} p={p} transiciones={transiciones} onClose={() => setAbierta(null)} onCambio={cargar} />}
    </div>
  );
}
