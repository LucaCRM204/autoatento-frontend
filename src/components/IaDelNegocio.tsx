/**
 * Configuración > IA (dueño / admin): respuestas de IA del mes, "Pedir más
 * respuestas" y la información del negocio que usan el bot y el agente.
 * Prender/apagar la IA, el modelo, el cupo y los prompts los define PymeAtenta.
 */
import { useEffect, useState } from 'react';
import { api } from '../api';

export interface EstadoIa {
  activa: boolean; mes: string; cupo: number; cupo_plan: number; extra: number; usadas: number; restantes: number;
  porcentaje: number; permitido: boolean; motivo: string | null; motivo_texto: string | null;
  paquetes: { respuestas: number; precio: number }[]; moneda: string;
  pedido_pendiente: { id: number; respuestas: number | null; mensaje: string; creado: string } | null;
}

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none';
const fmt = (n: number) => n.toLocaleString('es-AR');
const plata = (n: number, moneda: string) => `${moneda === 'ARS' ? '$' : `${moneda} `}${fmt(n)}`;
const errorDe = (e: unknown, def: string) => (e as { response?: { data?: { error?: string } } })?.response?.data?.error || def;

const CAMPOS: { key: 'horarios' | 'precios' | 'productos' | 'otros'; label: string; ayuda: string; filas: number }[] = [
  { key: 'horarios', label: 'Horarios de atención', ayuda: 'Ej.: Lunes a viernes de 9 a 18, sábados de 9 a 13.', filas: 3 },
  { key: 'precios', label: 'Precios', ayuda: 'Lo que el bot puede informar. Si no querés que dé precios, dejalo vacío.', filas: 5 },
  { key: 'productos', label: 'Productos y servicios', ayuda: 'Qué vendés o qué servicios das, con lo que haga falta para responder bien.', filas: 5 },
  { key: 'otros', label: 'Otros datos', ayuda: 'Dirección, formas de pago, envíos, promociones vigentes, etc.', filas: 4 },
];
const MAX = 4000;

export default function IaDelNegocio() {
  const [ia, setIa] = useState<EstadoIa | null>(null);
  const [error, setError] = useState('');
  const cargar = () => api.get('/ia').then((r) => { setIa(r.data); setError(''); }).catch((e) => setError(errorDe(e, 'No se pudo cargar el consumo de IA')));
  useEffect(() => { cargar(); }, []);

  return (
    <div className="space-y-6">
      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">{error}</div>}
      {!ia && !error && <p className="text-sm text-gray-500">Cargando…</p>}
      {ia && <Respuestas ia={ia} onPedido={cargar} />}
      <InfoNegocio />
      <p className="text-xs text-gray-500">
        Prender o apagar la IA, el modelo, el cupo mensual y las instrucciones base del bot y del agente los configura PymeAtenta.
        Si necesitás cambiar algo de eso, escribinos.
      </p>
    </div>
  );
}

function Respuestas({ ia, onPedido }: { ia: EstadoIa; onPedido: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const color = !ia.permitido ? 'bg-red-500' : ia.porcentaje >= 80 ? 'bg-amber-500' : 'bg-green-500';
  return (
    <section className={`rounded-xl border p-4 ${!ia.permitido ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-800">Respuestas de IA de {ia.mes}</h3>
        <span className="text-xs text-gray-500">Bot de WhatsApp + Agente IA · se reinicia cada mes</span>
      </div>
      <div className="mt-2 flex items-end gap-2">
        <span className="text-3xl font-bold text-gray-900">{fmt(ia.usadas)}</span>
        <span className="text-sm text-gray-600 pb-1">de {fmt(ia.cupo)}{ia.extra ? ` (incluye ${fmt(ia.extra)} extra)` : ''}</span>
      </div>
      <div className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden" role="progressbar" aria-valuenow={ia.porcentaje} aria-valuemin={0} aria-valuemax={100} aria-label="Respuestas usadas">
        <div className={`h-full ${color}`} style={{ width: `${Math.min(100, ia.porcentaje)}%` }} />
      </div>
      {!ia.permitido && (
        <p className="mt-3 text-sm text-red-700">
          {ia.motivo_texto || 'La IA está en pausa.'} Mientras tanto, el bot avisa al cliente que en breve le escribe una persona
          y el lead queda asignado y marcado <strong>Para atender</strong>.
        </p>
      )}
      {ia.permitido && ia.porcentaje >= 80 && <p className="mt-3 text-sm text-amber-800">Te quedan {fmt(ia.restantes)} respuestas este mes.</p>}
      <div className="mt-4">
        {ia.pedido_pendiente ? (
          <p className="text-sm text-gray-700">
            Pediste {ia.pedido_pendiente.respuestas ? `${fmt(ia.pedido_pendiente.respuestas)} respuestas más` : 'más respuestas'} el{' '}
            {new Date(ia.pedido_pendiente.creado).toLocaleDateString('es-AR')}. PymeAtenta te contacta para habilitarlas.
          </p>
        ) : abierto ? (
          <PedirMas ia={ia} onCancelar={() => setAbierto(false)} onListo={() => { setAbierto(false); onPedido(); }} />
        ) : (
          <button onClick={() => setAbierto(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
            Pedir más respuestas
          </button>
        )}
      </div>
    </section>
  );
}

function PedirMas({ ia, onCancelar, onListo }: { ia: EstadoIa; onCancelar: () => void; onListo: () => void }) {
  const [respuestas, setRespuestas] = useState<number | ''>(ia.paquetes[0]?.respuestas ?? '');
  const [mensaje, setMensaje] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const enviar = async () => {
    setEnviando(true);
    setError('');
    try {
      await api.post('/ia/pedir-mas', { respuestas: respuestas === '' ? null : respuestas, mensaje: mensaje.trim() || undefined });
      onListo();
    } catch (e) {
      setError(errorDe(e, 'No se pudo enviar el pedido, probá de nuevo'));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <div className="space-y-3 rounded-lg border border-gray-200 bg-white p-3">
      {ia.paquetes.length > 0 && (
        <fieldset>
          <legend className="text-sm font-medium text-gray-700 mb-2">¿Cuántas respuestas más necesitás?</legend>
          <div className="flex flex-wrap gap-2">
            {ia.paquetes.map((p) => (
              <label key={p.respuestas} className={`px-3 py-2 rounded-lg border text-sm cursor-pointer ${respuestas === p.respuestas ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-gray-300 text-gray-700'}`}>
                <input type="radio" name="paquete" className="sr-only" checked={respuestas === p.respuestas} onChange={() => setRespuestas(p.respuestas)} />
                {fmt(p.respuestas)} respuestas{p.precio > 0 ? ` · ${plata(p.precio, ia.moneda)}` : ''}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div>
        <label htmlFor="ia-pedido-msg" className="block text-sm font-medium text-gray-700 mb-1">Comentario (opcional)</label>
        <textarea id="ia-pedido-msg" className={input} rows={2} maxLength={1000} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
      </div>
      <p className="text-xs text-gray-500">No se cobra nada acá: PymeAtenta te contacta para coordinar el pago y habilitarlas.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button disabled={enviando} onClick={enviar} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
          {enviando ? 'Enviando…' : 'Enviar pedido'}
        </button>
        <button disabled={enviando} onClick={onCancelar} className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50">Cancelar</button>
      </div>
    </div>
  );
}

function InfoNegocio() {
  const [info, setInfo] = useState<Record<string, string> | null>(null);
  const [guardado, setGuardado] = useState<Record<string, string>>({});
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; msg: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    api.get('/ia/negocio')
      .then((r) => { setInfo(r.data.info || {}); setGuardado(r.data.info || {}); })
      .catch((e) => setEstado({ tipo: 'error', msg: errorDe(e, 'No se pudo cargar la información del negocio') }));
  }, []);
  if (!info) return estado ? <p className="text-sm text-red-600">{estado.msg}</p> : null;
  const cambiado = CAMPOS.some((c) => (info[c.key] || '') !== (guardado[c.key] || ''));
  const guardar = async () => {
    setOcupado(true);
    setEstado(null);
    try {
      const { data } = await api.put('/ia/negocio', Object.fromEntries(CAMPOS.map((c) => [c.key, info[c.key] || ''])));
      setInfo(data.info);
      setGuardado(data.info);
      setEstado({ tipo: 'ok', msg: 'Guardado. El bot y el agente ya usan esta información.' });
    } catch (e) {
      setEstado({ tipo: 'error', msg: errorDe(e, 'No se pudo guardar') });
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-800">Información del negocio</h3>
        <p className="text-xs text-gray-500 mt-1">El bot de WhatsApp y el agente la usan para responder. Escribila como se la explicarías a alguien nuevo del equipo.</p>
      </div>
      {CAMPOS.map((c) => (
        <div key={c.key}>
          <label htmlFor={`negocio-${c.key}`} className="block text-sm font-medium text-gray-700 mb-1">{c.label}</label>
          <textarea id={`negocio-${c.key}`} className={input} rows={c.filas} maxLength={MAX} placeholder={c.ayuda}
            value={info[c.key] || ''} onChange={(e) => setInfo({ ...info, [c.key]: e.target.value })} />
          <p className="text-xs text-gray-400 text-right">{(info[c.key] || '').length} / {MAX}</p>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={ocupado || !cambiado} onClick={guardar} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
          {ocupado ? 'Guardando…' : 'Guardar'}
        </button>
        {!cambiado && !estado && <span className="text-xs text-gray-500">Sin cambios</span>}
        {estado && <span className={`text-sm ${estado.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{estado.msg}</span>}
      </div>
    </section>
  );
}
