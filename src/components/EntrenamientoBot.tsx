/**
 * Configuración > Entrenamiento del bot (dueño / admin): lo que el bot de
 * WhatsApp sabe del negocio (qué vende, precios, horarios, zona, preguntas
 * frecuentes, tono) y el horario de atención. Arranca de la plantilla del rubro.
 * El bot nunca inventa: lo que no esté acá, lo deriva a una persona.
 */
import { useEffect, useState } from 'react';
import { api } from '../api';

type Campo = 'productos' | 'precios' | 'horarios' | 'zona' | 'faq' | 'tono' | 'otros';
type Horario = { dias: number[]; desde: string; hasta: string } | null;

const CAMPOS: { key: Campo; label: string; ayuda: string; filas: number }[] = [
  { key: 'productos', label: 'Qué vendés', ayuda: 'Productos o servicios, con lo que haga falta para responder bien (modelos, tipos de propiedad, especialidades…).', filas: 5 },
  { key: 'precios', label: 'Precios', ayuda: 'Lo que el bot puede informar: precios, desde cuánto, formas de pago, financiación. Si no querés que dé precios, escribí "No dar precios, derivar".', filas: 4 },
  { key: 'horarios', label: 'Horarios', ayuda: 'Ej.: Lunes a viernes de 9 a 18, sábados de 9 a 13.', filas: 2 },
  { key: 'zona', label: 'Zona y dirección', ayuda: 'Dónde están, a qué zonas llegan, si hacen envíos o visitas.', filas: 2 },
  { key: 'faq', label: 'Preguntas frecuentes', ayuda: 'Una por línea, con su respuesta. Ej.: ¿Aceptan usados? Sí, los tasamos en el momento.', filas: 6 },
  { key: 'tono', label: 'Tono', ayuda: 'Cómo querés que hable. Ej.: Cercano, de vos, sin emojis de más.', filas: 2 },
  { key: 'otros', label: 'Otros datos', ayuda: 'Promociones vigentes, garantías, requisitos, lo que no entre arriba.', filas: 3 },
];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MAX = 4000;
const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none';
const errorDe = (e: unknown, def: string) => (e as { response?: { data?: { error?: string } } })?.response?.data?.error || def;
const vacio = (info: Record<string, string>) => CAMPOS.every((c) => !(info[c.key] || '').trim());

export default function EntrenamientoBot() {
  const [info, setInfo] = useState<Record<string, string> | null>(null);
  const [guardado, setGuardado] = useState<Record<string, string>>({});
  const [horario, setHorario] = useState<Horario>(null);
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; msg: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    api.get('/ia/negocio')
      .then((r) => { setInfo(r.data.info || {}); setGuardado(r.data.info || {}); setHorario(r.data.horario || null); })
      .catch((e) => setEstado({ tipo: 'error', msg: errorDe(e, 'No se pudo cargar el entrenamiento del bot') }));
  }, []);

  if (!info) return estado ? <p className="text-sm text-red-600">{estado.msg}</p> : <p className="text-sm text-gray-500">Cargando…</p>;
  const cambiado = CAMPOS.some((c) => (info[c.key] || '') !== (guardado[c.key] || ''));
  const pendientes = CAMPOS.filter((c) => /\[[^\]]+\]/.test(info[c.key] || '')).map((c) => c.label);

  const guardar = async () => {
    setOcupado(true);
    setEstado(null);
    try {
      const { data } = await api.put('/ia/negocio', Object.fromEntries(CAMPOS.map((c) => [c.key, info[c.key] || ''])));
      setInfo(data.info);
      setGuardado(data.info);
      setEstado({ tipo: 'ok', msg: 'Guardado. El bot ya responde con esto.' });
    } catch (e) {
      setEstado({ tipo: 'error', msg: errorDe(e, 'No se pudo guardar') });
    } finally {
      setOcupado(false);
    }
  };

  const usarPlantilla = async () => {
    if (!vacio(info) && !window.confirm('Se reemplaza lo que escribiste por la plantilla del rubro (no se guarda hasta que toques Guardar). ¿Seguimos?')) return;
    try {
      const { data } = await api.get('/ia/negocio/plantilla');
      setInfo({ ...data.plantilla });
      setEstado({ tipo: 'ok', msg: 'Plantilla cargada: completá lo que está entre [corchetes] y tocá Guardar.' });
    } catch (e) {
      setEstado({ tipo: 'error', msg: errorDe(e, 'No se pudo cargar la plantilla') });
    }
  };

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">Entrenamiento del bot</h3>
          <p className="text-xs text-gray-500 mt-1">
            Lo que el bot de WhatsApp sabe de tu negocio. Escribilo como se lo explicarías a alguien nuevo del equipo.
            El bot nunca inventa: si le preguntan algo que no está acá, le pasa la charla a una persona.
          </p>
        </div>
        {pendientes.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-sm">
            Falta completar lo que está entre [corchetes] en: {pendientes.join(', ')}. El bot ignora esas partes hasta que las completes.
          </div>
        )}
        {CAMPOS.map((c) => (
          <div key={c.key}>
            <label htmlFor={`bot-${c.key}`} className="block text-sm font-medium text-gray-700 mb-1">{c.label}</label>
            <textarea id={`bot-${c.key}`} className={input} rows={c.filas} maxLength={MAX} placeholder={c.ayuda}
              value={info[c.key] || ''} onChange={(e) => setInfo({ ...info, [c.key]: e.target.value })} />
            <p className="text-xs text-gray-400 text-right">{(info[c.key] || '').length} / {MAX}</p>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={ocupado || !cambiado} onClick={guardar} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {ocupado ? 'Guardando…' : 'Guardar'}
          </button>
          <button type="button" onClick={usarPlantilla} className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Usar la plantilla de mi rubro
          </button>
          {!cambiado && !estado && <span className="text-xs text-gray-500">Sin cambios</span>}
          {estado && <span role="status" className={`text-sm ${estado.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{estado.msg}</span>}
        </div>
      </section>
      <HorarioBot inicial={horario} />
    </div>
  );
}

/** Horario de atención: fuera de horario el bot igual responde, y avisa cuándo escribe una persona. */
function HorarioBot({ inicial }: { inicial: Horario }) {
  const [activo, setActivo] = useState(!!inicial);
  const [h, setH] = useState<{ dias: number[]; desde: string; hasta: string }>(inicial || { dias: [1, 2, 3, 4, 5], desde: '09:00', hasta: '18:00' });
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const guardar = async () => {
    setOcupado(true);
    setMsg(null);
    try {
      const { data } = await api.put('/ia/horario', activo ? h : { activo: false });
      setMsg({ tipo: 'ok', texto: data.mensaje || 'Guardado' });
    } catch (e) {
      setMsg({ tipo: 'error', texto: errorDe(e, 'No se pudo guardar el horario') });
    } finally {
      setOcupado(false);
    }
  };
  const toggleDia = (d: number) => setH({ ...h, dias: h.dias.includes(d) ? h.dias.filter((x) => x !== d) : [...h.dias, d].sort() });

  return (
    <section className="space-y-3 border-t border-gray-100 pt-6">
      <div>
        <h3 className="text-sm font-semibold text-gray-800">Horario de atención de las personas</h3>
        <p className="text-xs text-gray-500 mt-1">
          El bot responde siempre. Fuera de este horario, cuando haga falta una persona, le avisa al cliente cuándo lo van a contactar.
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
        Tenemos horario de atención
      </label>
      {activo && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Días de atención">
            {DIAS.map((d, i) => (
              <button key={d} type="button" aria-pressed={h.dias.includes(i)} onClick={() => toggleDia(i)}
                className={`min-w-[3rem] px-2.5 py-1.5 rounded-lg text-sm border ${h.dias.includes(i) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300'}`}>
                {d}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
            <label htmlFor="bot-desde">De</label>
            <input id="bot-desde" type="time" className="px-2 py-1.5 border border-gray-300 rounded-lg" value={h.desde} onChange={(e) => setH({ ...h, desde: e.target.value })} />
            <label htmlFor="bot-hasta">a</label>
            <input id="bot-hasta" type="time" className="px-2 py-1.5 border border-gray-300 rounded-lg" value={h.hasta} onChange={(e) => setH({ ...h, hasta: e.target.value })} />
            <span className="text-xs text-gray-500">(hora de Argentina)</span>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={ocupado} onClick={guardar} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
          {ocupado ? 'Guardando…' : 'Guardar horario'}
        </button>
        {msg && <span role="status" className={`text-sm ${msg.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{msg.texto}</span>}
      </div>
    </section>
  );
}
