/**
 * ============================================
 * FICHA DEL LEAD (página propia: /t/<slug>/leads/<id>)
 * ============================================
 * Encabezado con etapa, temperatura y vendedor (se cambian desde ahí), de
 * dónde vino, la charla de WhatsApp en grande, la línea de tiempo, notas,
 * recordatorios y los datos del rubro y del formulario.
 * En el celular las secciones van en pestañas y la charla ocupa la pantalla.
 * Todo sale de GET /api/leads/:id/ficha (mismos permisos que la lista).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, MessageCircle, Clock, StickyNote, ClipboardList, Megaphone, CalendarClock,
  UserCheck, ArrowRightLeft, PencilLine, Sparkles, RefreshCw, Check, Phone,
} from 'lucide-react';
import { api } from '../api';
import { avisar, mensajeDeError, estadoHttp } from '../ui/avisos';
import { estados, fuentes, campoColumna, v as vocab } from '../tenant/crm';
import { CamposFicha, EtiquetaSelector } from '../components/CamposLead';
import ChatWhatsApp, { BurbujaMensaje, type MensajeWA } from '../components/ChatWhatsApp';
import OrigenLead from './OrigenLead';
import { camposFormulario, type Origen } from './origen';
import { linkWhatsApp } from '../utils/telefono';
import { diaLocal } from '../utils/fechas';

type Usuario = { id: number; name: string; role: string; active?: boolean | number };

type Evento = { tipo: 'creacion' | 'etapa' | 'reasignacion' | 'cambio' | 'nota' | 'recordatorio' | 'mensaje' | 'llamada'; cuando: string | null; quien: string | null; texto: string };
type Nota = { id: number; texto: string; usuario: string; user_id: number; timestamp: string };
type Recordatorio = { id: number; fecha: string; hora: string; descripcion: string; completado: boolean; creado_por: string | null };
type LeadFicha = {
  id: number; nombre: string; telefono: string; modelo?: string | null; marca?: string | null; formaPago?: string | null;
  infoUsado?: string | null; estado: string; etiqueta?: string | null; fuente?: string | null; notas?: string | null;
  campos?: Record<string, unknown> | null; vendedor: number | null; vendedor_nombre: string | null; vendedor_activo: boolean | null;
  created_at: string; creado_por_nombre: string | null; atender_humano?: number | boolean; atender_motivo?: string | null;
  vendido_por?: string | null; vendido_at?: string | null;
};
type Llamada = { id: number; duracion_segundos: number; resultado: string; notas: string | null; created_at: string; usuario: string | null };
type Ficha = {
  lead: LeadFicha; origen: Origen; ultima_actividad: string | null; eventos: Evento[]; notas: Nota[]; recordatorios: Recordatorio[]; mensajes: MensajeWA[];
  llamadas?: Llamada[]; resultados_llamada?: Record<string, string>;
};

type Props = {
  leadId: number;
  puedeRegistrarLlamada?: boolean;
  vendedoresReasignables: Usuario[];
  puedeReasignar: (vendedorActual: number | null) => boolean;
  chatHabilitado: boolean;
  onVolver: () => void;
  /** Scoring prendido y con permiso de cargar ventas: botón "Cargar venta". */
  onCargarVenta?: () => void;
};

type Pestana = 'chat' | 'origen' | 'historial' | 'notas' | 'datos';
const PESTANAS: Array<{ key: Pestana; label: string; Icon: typeof Clock }> = [
  { key: 'chat', label: 'Conversación', Icon: MessageCircle },
  { key: 'origen', label: 'Origen', Icon: Megaphone },
  { key: 'historial', label: 'Historial', Icon: Clock },
  { key: 'notas', label: 'Seguimiento', Icon: StickyNote },
  { key: 'datos', label: 'Datos', Icon: ClipboardList },
];

const ICONO_EVENTO: Record<Evento['tipo'], { Icon: typeof Clock; cls: string }> = {
  creacion: { Icon: Sparkles, cls: 'bg-blue-100 text-blue-700' },
  etapa: { Icon: ArrowRightLeft, cls: 'bg-purple-100 text-purple-700' },
  reasignacion: { Icon: UserCheck, cls: 'bg-amber-100 text-amber-800' },
  cambio: { Icon: PencilLine, cls: 'bg-gray-100 text-gray-700' },
  nota: { Icon: StickyNote, cls: 'bg-yellow-100 text-yellow-800' },
  recordatorio: { Icon: CalendarClock, cls: 'bg-teal-100 text-teal-800' },
  mensaje: { Icon: MessageCircle, cls: 'bg-green-100 text-green-800' },
  llamada: { Icon: Phone, cls: 'bg-sky-100 text-sky-800' },
};

function fechaHora(s?: string | null) {
  if (!s) return '—';
  const d = new Date(s);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function haceCuanto(s?: string | null) {
  if (!s) return '—';
  const d = new Date(s).getTime();
  if (isNaN(d)) return '—';
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const dias = Math.round(h / 24);
  return dias === 1 ? 'ayer' : `hace ${dias} días`;
}

export default function FichaLead({ leadId, puedeRegistrarLlamada = false, vendedoresReasignables, puedeReasignar, chatHabilitado, onVolver, onCargarVenta }: Props) {
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [error, setError] = useState<{ msg: string; codigo?: number } | null>(null);
  const [cargando, setCargando] = useState(true);
  const [pestana, setPestana] = useState<Pestana>('chat');
  const [guardando, setGuardando] = useState(false);
  const [nota, setNota] = useState('');
  const [rec, setRec] = useState({ fecha: diaLocal(), hora: '10:00', descripcion: '' });
  const [verTodo, setVerTodo] = useState(false);
  const [llamada, setLlamada] = useState({ resultado: '', minutos: '', notas: '' });

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const r = await api.get(`/leads/${leadId}/ficha`);
      setFicha(r.data);
      setError(null);
    } catch (e) {
      const codigo = estadoHttp(e);
      setError({
        codigo,
        msg: codigo === 404 ? 'Este lead no existe o fue eliminado.'
          : codigo === 403 ? 'No tenés acceso a este lead: es de otro equipo.'
          : mensajeDeError(e, 'No se pudo cargar la ficha del lead.'),
      });
    } finally {
      setCargando(false);
    }
  }, [leadId]);

  useEffect(() => { cargar(); window.scrollTo(0, 0); }, [cargar]);

  const lead = ficha?.lead;
  const cambiar = async (cambios: Record<string, unknown>, ok: string) => {
    if (!lead) return;
    setGuardando(true);
    try {
      await api.put(`/leads/${lead.id}`, cambios);
      avisar(ok, 'ok');
      await cargar(true);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo guardar el cambio. Probá de nuevo.'), 'error');
    } finally {
      setGuardando(false);
    }
  };

  const agregarNota = async () => {
    const texto = nota.trim();
    if (!texto || !lead) return;
    setGuardando(true);
    try {
      await api.post(`/notas/leads/${lead.id}/notas`, { texto });
      setNota('');
      await cargar(true);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo guardar la nota. Probá de nuevo.'), 'error');
    } finally {
      setGuardando(false);
    }
  };

  const registrarLlamada = async () => {
    if (!lead || !llamada.resultado) return;
    setGuardando(true);
    try {
      const min = Number(String(llamada.minutos).replace(',', '.')) || 0;
      await api.post(`/leads/${lead.id}/llamadas`, { resultado: llamada.resultado, duracion_segundos: Math.round(min * 60), notas: llamada.notas.trim() });
      setLlamada({ resultado: '', minutos: '', notas: '' });
      avisar('Llamada registrada', 'ok');
      await cargar(true);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo registrar la llamada. Probá de nuevo.'), 'error');
    } finally {
      setGuardando(false);
    }
  };

  const agregarRecordatorio = async () => {
    if (!lead || !rec.descripcion.trim() || !rec.fecha || !rec.hora) return;
    setGuardando(true);
    try {
      await api.post('/recordatorios/recordatorios', { leadId: lead.id, fecha: rec.fecha, hora: rec.hora, descripcion: rec.descripcion.trim() });
      setRec((r) => ({ ...r, descripcion: '' }));
      avisar('Recordatorio guardado', 'ok');
      await cargar(true);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo guardar el recordatorio. Probá de nuevo.'), 'error');
    } finally {
      setGuardando(false);
    }
  };

  const marcarHecho = async (r: Recordatorio) => {
    try {
      await api.put(`/recordatorios/recordatorios/${r.id}`, { completado: !r.completado });
      await cargar(true);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo actualizar el recordatorio.'), 'error');
    }
  };

  const eventos = useMemo(() => (ficha?.eventos || []), [ficha]);
  const eventosVisibles = verTodo ? eventos : eventos.slice(0, 40);

  if (cargando && !ficha) {
    return (
      <div className="flex items-center justify-center gap-3 py-24 text-gray-600" role="status">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" /> Cargando la ficha…
      </div>
    );
  }
  if (error || !ficha || !lead) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p role="alert" className="mb-4 text-gray-800">{error?.msg || 'No se pudo cargar la ficha del lead.'}</p>
        <div className="flex justify-center gap-2">
          <button onClick={onVolver} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Volver</button>
          {error?.codigo !== 404 && error?.codigo !== 403 && (
            <button onClick={() => cargar()} className="rounded-lg bg-primario px-4 py-2 text-sm font-medium text-white">Reintentar</button>
          )}
        </div>
      </div>
    );
  }

  const etapa = estados[lead.estado];
  const fuente = fuentes[String(lead.fuente || '')];
  const reasignable = puedeReasignar(lead.vendedor);
  const opcionesVendedor = vendedoresReasignables.some((u) => u.id === lead.vendedor) || !lead.vendedor
    ? vendedoresReasignables
    : [...vendedoresReasignables, { id: lead.vendedor, name: lead.vendedor_nombre || `#${lead.vendedor}`, role: '' }];
  const delFormulario = camposFormulario(ficha.origen.formulario);
  const cMod = campoColumna('modelo');
  const cPago = campoColumna('formaPago');
  const cUsado = campoColumna('infoUsado');
  const tabCls = (k: Pestana) => (pestana === k ? 'block' : 'hidden lg:block');

  const conversacion = (
    <section aria-labelledby="titulo-chat" className={`${tabCls('chat')} overflow-hidden rounded-xl border border-gray-200 bg-white`}>
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <h3 id="titulo-chat" className="flex items-center gap-2 font-semibold text-gray-800"><MessageCircle size={18} className="text-green-600" /> Conversación de WhatsApp</h3>
        {!chatHabilitado && <span className="text-xs text-gray-500">Solo lectura</span>}
      </div>
      <div className="h-[calc(100dvh-15rem)] min-h-[22rem] lg:h-[68vh]">
        {chatHabilitado ? (
          <ChatWhatsApp leadId={lead.id} grande iniciales={ficha.mensajes} onEnviado={() => cargar(true)} />
        ) : (
          <div className="h-full space-y-2 overflow-y-auto p-4" style={{ backgroundColor: '#e5ddd5' }}>
            {ficha.mensajes.length === 0
              ? <p className="py-12 text-center text-sm text-gray-700">Todavía no hay mensajes de WhatsApp con este cliente.</p>
              : ficha.mensajes.map((m) => <BurbujaMensaje key={m.id} msg={m} grande />)}
          </div>
        )}
      </div>
    </section>
  );

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <div className="rounded-xl border border-gray-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-start gap-3">
          <button onClick={onVolver} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" aria-label="Volver a la lista">
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-xl font-bold text-gray-900 sm:text-2xl">{lead.nombre}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium text-white ${etapa?.color || 'bg-gray-500'}`}>{etapa?.label || lead.estado}</span>
              {!!lead.atender_humano && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">Para atender</span>}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-700">
              <span>{lead.telefono}</span>
              {lead.telefono && (
                <a href={linkWhatsApp(lead.telefono)} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-green-600 px-3 py-1 text-xs font-medium text-white hover:bg-green-700">
                  <MessageCircle size={14} /> Abrir WhatsApp
                </a>
              )}
              {onCargarVenta && !estados[lead.estado]?.protegida && (
                <button onClick={onCargarVenta}
                  className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700">
                  <ClipboardList size={14} /> Cargar venta
                </button>
              )}
            </div>
          </div>
          <button onClick={() => cargar(true)} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" aria-label="Actualizar la ficha" title="Actualizar">
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 xl:grid-cols-4">
          <div className="text-sm">
            <label htmlFor="ficha-etapa" className="block text-gray-500 sm:mb-1">Etapa</label>
            <select id="ficha-etapa" value={lead.estado} disabled={guardando}
              onChange={(e) => cambiar({ estado: e.target.value }, `Etapa: ${estados[e.target.value]?.label || e.target.value}`)}
              className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm sm:px-3 sm:py-2">
              {Object.entries(estados).filter(([k, e]) => !e.protegida || k === lead.estado).map(([k, e]) => <option key={k} value={k}>{e.label}</option>)}
              {!(lead.estado in estados) && <option value={lead.estado}>{lead.estado}</option>}
            </select>
          </div>
          <div className="text-sm">
            <label htmlFor="ficha-vendedor" className="block text-gray-500 sm:mb-1">Vendedor</label>
            {reasignable ? (
              <select id="ficha-vendedor" value={lead.vendedor ?? ''} disabled={guardando}
                onChange={(e) => {
                  const id = e.target.value ? Number(e.target.value) : null;
                  const nombre = opcionesVendedor.find((u) => u.id === id)?.name;
                  cambiar({ vendedor: id }, id ? `Reasignado a ${nombre}` : 'Quedó sin asignar');
                }}
                className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm sm:px-3 sm:py-2">
                <option value="">Sin asignar</option>
                {opcionesVendedor.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            ) : (
              <span id="ficha-vendedor" className="block rounded-lg bg-gray-50 px-3 py-2 text-gray-900">{lead.vendedor_nombre || 'Sin asignar'}</span>
            )}
          </div>
          <div className="text-sm">
            <span className="block text-gray-500 sm:mb-1">Entró</span>
            <span className="block text-gray-900 sm:py-2">{fechaHora(lead.created_at)}</span>
          </div>
          <div className="text-sm">
            <span className="block text-gray-500 sm:mb-1">Última actividad</span>
            <span className="block text-gray-900 sm:py-2" title={fechaHora(ficha.ultima_actividad)}>{haceCuanto(ficha.ultima_actividad)}</span>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm text-gray-500">Temperatura</span>
          <EtiquetaSelector etiqueta={lead.etiqueta} disabled={guardando}
            onChange={(et) => cambiar({ etiqueta: et }, et ? 'Temperatura actualizada' : 'Temperatura quitada')} />
        </div>
        {(lead.vendido_por || lead.vendido_at) && (
          <p className="mt-2 text-sm text-gray-700">
            <span className="text-gray-500">Venta:</span> {[lead.vendido_por && `vendió ${lead.vendido_por}`, lead.vendido_at && `el ${new Date(lead.vendido_at).toLocaleDateString('es-AR')}`].filter(Boolean).join(' ')}
          </p>
        )}
      </div>

      {/* Pestañas (celular y tablet) */}
      <div role="tablist" aria-label="Secciones de la ficha" className="sticky top-14 z-10 -mx-3 flex gap-1 overflow-x-auto bg-gray-100 px-3 py-1 md:top-0 lg:hidden">
        {PESTANAS.map(({ key, label, Icon }) => (
          <button key={key} role="tab" aria-selected={pestana === key} onClick={() => setPestana(key)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium ${pestana === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          {conversacion}
          {/* Historial */}
          <section aria-labelledby="titulo-historial" className={`${tabCls('historial')} rounded-xl border border-gray-200 bg-white p-4`}>
            <h3 id="titulo-historial" className="mb-3 flex items-center gap-2 font-semibold text-gray-800"><Clock size={18} /> Historial</h3>
            {eventos.length === 0 ? (
              <p className="text-sm text-gray-600">Todavía no hay movimientos.</p>
            ) : (
              <ol className="space-y-3">
                {eventosVisibles.map((e, i) => {
                  const { Icon, cls } = ICONO_EVENTO[e.tipo] || ICONO_EVENTO.cambio;
                  return (
                    <li key={i} className="flex gap-3">
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${cls}`}><Icon size={15} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm text-gray-900">{e.texto}</p>
                        <p className="text-xs text-gray-500">{e.quien ? `${e.quien} · ` : ''}{fechaHora(e.cuando)}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {eventos.length > 40 && (
              <button onClick={() => setVerTodo((x) => !x)} className="mt-3 text-sm font-medium text-blue-700 hover:underline">
                {verTodo ? 'Ver menos' : `Ver los ${eventos.length} movimientos`}
              </button>
            )}
          </section>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className={tabCls('origen')}><OrigenLead leadId={lead.id} origen={ficha.origen} /></div>

          {/* Notas y recordatorios */}
          <section aria-labelledby="titulo-seguimiento" className={`${tabCls('notas')} rounded-xl border border-gray-200 bg-white p-4`}>
            <h3 id="titulo-seguimiento" className="mb-3 flex items-center gap-2 font-semibold text-gray-800"><StickyNote size={18} /> Notas y recordatorios</h3>
            <div className="space-y-2">
              <label htmlFor="nueva-nota" className="sr-only">Nueva nota</label>
              <textarea id="nueva-nota" value={nota} onChange={(e) => setNota(e.target.value)} rows={2}
                placeholder="Escribí una nota para el equipo…" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <div className="flex justify-end">
                <button onClick={agregarNota} disabled={guardando || !nota.trim()}
                  className="rounded-lg bg-primario px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">Guardar nota</button>
              </div>
            </div>
            <ul className="mt-3 space-y-2">
              {ficha.notas.length === 0 && <li className="text-sm text-gray-600">Todavía no hay notas.</li>}
              {ficha.notas.map((n) => (
                <li key={n.id} className="rounded-lg bg-yellow-50 p-3">
                  <p className="whitespace-pre-wrap break-words text-sm text-gray-900">{n.texto}</p>
                  <p className="mt-1 text-xs text-gray-600">{n.usuario} · {fechaHora(n.timestamp)}</p>
                </li>
              ))}
            </ul>

            <h4 className="mb-2 mt-5 text-sm font-semibold text-gray-700">Recordatorios de seguimiento</h4>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-gray-600">Fecha
                <input type="date" value={rec.fecha} onChange={(e) => setRec({ ...rec, fecha: e.target.value })} className="mt-0.5 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
              </label>
              <label className="text-xs text-gray-600">Hora
                <input type="time" value={rec.hora} onChange={(e) => setRec({ ...rec, hora: e.target.value })} className="mt-0.5 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
              </label>
              <label className="col-span-2 text-xs text-gray-600">Qué hay que hacer
                <input type="text" value={rec.descripcion} onChange={(e) => setRec({ ...rec, descripcion: e.target.value })}
                  placeholder="Ej: mandarle la cotización" className="mt-0.5 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
              </label>
            </div>
            <div className="mt-2 flex justify-end">
              <button onClick={agregarRecordatorio} disabled={guardando || !rec.descripcion.trim()}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50">Agregar recordatorio</button>
            </div>
            <ul className="mt-3 space-y-2">
              {ficha.recordatorios.length === 0 && <li className="text-sm text-gray-600">No hay recordatorios.</li>}
              {ficha.recordatorios.map((r) => (
                <li key={r.id} className="flex items-start gap-3 rounded-lg border border-gray-100 p-2.5">
                  <button onClick={() => marcarHecho(r)} aria-label={r.completado ? 'Marcar como pendiente' : 'Marcar como hecho'}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${r.completado ? 'border-green-600 bg-green-600 text-white' : 'border-gray-400 bg-white'}`}>
                    {r.completado && <Check size={14} />}
                  </button>
                  <div className="min-w-0">
                    <p className={`break-words text-sm ${r.completado ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{r.descripcion}</p>
                    <p className="text-xs text-gray-600">{r.fecha.split('-').reverse().join('/')} {r.hora}{r.creado_por ? ` · ${r.creado_por}` : ''}</p>
                  </div>
                </li>
              ))}
            </ul>

            <h4 className="mb-2 mt-5 flex items-center gap-1.5 text-sm font-semibold text-gray-700"><Phone size={15} /> Llamadas</h4>
            {puedeRegistrarLlamada && (
              <div className="space-y-2 rounded-lg border border-gray-100 p-2.5">
                <div role="radiogroup" aria-label="Cómo salió la llamada" className="flex flex-wrap gap-1.5">
                  {Object.entries(ficha.resultados_llamada || {}).map(([k, label]) => (
                    <button key={k} type="button" role="radio" aria-checked={llamada.resultado === k}
                      onClick={() => setLlamada({ ...llamada, resultado: k })}
                      className={`rounded-full border px-2.5 py-1 text-xs ${llamada.resultado === k ? 'border-primario bg-primario text-white' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}>{label}</button>
                  ))}
                </div>
                <div className="grid grid-cols-[6rem_1fr] gap-2">
                  <label className="text-xs text-gray-600">Minutos
                    <input type="number" min={0} step={0.5} inputMode="decimal" value={llamada.minutos} onChange={(e) => setLlamada({ ...llamada, minutos: e.target.value })}
                      className="mt-0.5 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
                  </label>
                  <label className="text-xs text-gray-600">Qué se habló
                    <input type="text" value={llamada.notas} onChange={(e) => setLlamada({ ...llamada, notas: e.target.value })}
                      placeholder="Opcional" className="mt-0.5 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button onClick={registrarLlamada} disabled={guardando || !llamada.resultado}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50">Registrar llamada</button>
                </div>
              </div>
            )}
            <ul className="mt-3 space-y-2">
              {(ficha.llamadas || []).length === 0 && <li className="text-sm text-gray-600">No hay llamadas registradas.</li>}
              {(ficha.llamadas || []).map((c) => (
                <li key={c.id} className="rounded-lg border border-gray-100 p-2.5">
                  <p className="text-sm text-gray-900">
                    {ficha.resultados_llamada?.[c.resultado] || c.resultado}
                    {c.duracion_segundos > 0 && <span className="text-gray-600"> · {Math.floor(c.duracion_segundos / 60)}:{String(c.duracion_segundos % 60).padStart(2, '0')} min</span>}
                  </p>
                  {c.notas && <p className="break-words text-sm text-gray-700">{c.notas}</p>}
                  <p className="text-xs text-gray-600">{c.usuario || '—'} · {fechaHora(c.created_at)}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Datos */}
          <section aria-labelledby="titulo-datos" className={`${tabCls('datos')} space-y-3`}>
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <h3 id="titulo-datos" className="mb-2 flex items-center gap-2 font-semibold text-gray-800"><ClipboardList size={18} /> Datos del {vocab('lead').toLowerCase()}</h3>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                <div><dt className="text-gray-500">Teléfono</dt><dd className="text-gray-900">{lead.telefono || '—'}</dd></div>
                <div><dt className="text-gray-500">Fuente</dt><dd className="text-gray-900">{fuente ? `${fuente.icon} ${fuente.label}` : lead.fuente || '—'}</dd></div>
                {cMod && <div><dt className="text-gray-500">{cMod.label}</dt><dd className="text-gray-900">{lead.modelo || '—'}</dd></div>}
                {cPago && <div><dt className="text-gray-500">{cPago.label}</dt><dd className="text-gray-900">{lead.formaPago || '—'}</dd></div>}
                {cUsado && lead.infoUsado && <div><dt className="text-gray-500">{cUsado.label}</dt><dd className="text-gray-900">{lead.infoUsado}</dd></div>}
                {lead.creado_por_nombre && <div><dt className="text-gray-500">Cargado por</dt><dd className="text-gray-900">{lead.creado_por_nombre}</dd></div>}
              </dl>
              {lead.notas && (
                <div className="mt-3">
                  <p className="text-sm text-gray-500">Observaciones</p>
                  <p className="whitespace-pre-wrap break-words text-sm text-gray-900">{lead.notas}</p>
                </div>
              )}
            </div>
            <CamposFicha campos={lead.campos} onGuardar={async (campos) => {
              await api.put(`/leads/${lead.id}`, { campos });
              avisar('Datos guardados', 'ok');
              await cargar(true);
            }} />
            {delFormulario.length > 0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-4">
                <h4 className="mb-2 font-medium text-gray-800">Lo que completó en el formulario</h4>
                <dl className="space-y-1 text-sm">
                  {delFormulario.map(([k, val]) => (
                    <div key={k} className="grid grid-cols-[minmax(7rem,40%)_1fr] gap-2">
                      <dt className="text-gray-500 first-letter:uppercase">{k}</dt><dd className="break-words text-gray-900">{val || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
