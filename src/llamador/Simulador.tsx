/**
 * Simulador: hablar con el agente sin discar. Por texto, o por voz desde el navegador (el micrófono
 * pasa a texto y la respuesta se lee en voz alta). Usa el mismo guion, reglas y datos del negocio que
 * las llamadas reales; al terminar muestra cómo quedaría en el CRM.
 */
import { useEffect, useRef, useState } from 'react';
import { llamador, type Analisis, type Resumen, type Turno } from './api';
import { Aviso, Boton, Campo, Chip, Tarjeta, input } from './ui';
import { avisar, mensajeDeError } from '../ui/avisos';

type Reconocedor = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const ClaseReconocedor = (): (new () => Reconocedor) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

function hablar(texto: string, alTerminar?: () => void) {
  if (!('speechSynthesis' in window)) { alTerminar?.(); return; }
  const u = new SpeechSynthesisUtterance(texto);
  const voces = window.speechSynthesis.getVoices();
  u.voice = voces.find((v) => v.lang === 'es-AR') || voces.find((v) => v.lang.startsWith('es-US') || v.lang === 'es-419') || voces.find((v) => v.lang.startsWith('es')) || null;
  u.lang = u.voice?.lang || 'es-AR';
  u.rate = 1.05;
  u.onend = () => alTerminar?.();
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

export default function Simulador({ res }: { res: Resumen }) {
  const [campaniaId, setCampaniaId] = useState<number | ''>(res.campanias.find((c) => c.estado !== 'terminada')?.id || '');
  const [objetivo, setObjetivo] = useState(res.objetivos[0]?.key || 'reactivar');
  const [contacto, setContacto] = useState({ nombre: 'Juan', consulta: '', cuando: '', con_quien: '' });
  const [charla, setCharla] = useState<Turno[]>([]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [fin, setFin] = useState<string | null>(null);
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [alertas, setAlertas] = useState<string[]>([]);
  const [voz, setVoz] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const rec = useRef<Reconocedor | null>(null);
  const abajo = useRef<HTMLDivElement | null>(null);
  const hayVoz = !!ClaseReconocedor();

  useEffect(() => { abajo.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [charla]);
  useEffect(() => () => { rec.current?.stop(); window.speechSynthesis?.cancel(); }, []);

  const base = () => (campaniaId ? { campania_id: Number(campaniaId) } : { objetivo });

  async function turno(historial: Turno[], dicho = '') {
    setPensando(true);
    setCharla(historial);
    try {
      const r = await llamador.simular({ ...base(), historial, contacto });
      const nueva = [...historial, { rol: 'agente' as const, texto: r.texto }];
      setCharla(nueva);
      if (r.alertas.length) setAlertas((a) => [...a, ...r.alertas]);
      const cierre = r.accion ? { terminar_llamada: 'El agente cortó la llamada.', pasar_a_persona: 'El agente pasó la llamada a una persona del negocio.', no_llamar_mas: 'Quedó en "no llamar más" (en una llamada real, no se lo vuelve a llamar nunca).' }[r.accion] || null : null;
      if (cierre) setFin(cierre);
      if (voz) hablar(r.texto, () => { if (!cierre) escuchar(nueva); });
      if (cierre) analizar(nueva);
    } catch (e) {
      avisar(mensajeDeError(e), 'error');
      if (dicho) { setCharla(historial.slice(0, -1)); setTexto(dicho); }
    } finally { setPensando(false); }
  }

  function empezar() {
    setCharla([]); setFin(null); setAnalisis(null); setAlertas([]);
    turno([]);
  }

  function decir(t: string, historial = charla) {
    const limpio = t.trim();
    if (!limpio || pensando || fin) return;
    setTexto('');
    turno([...historial, { rol: 'persona', texto: limpio }], limpio);
  }

  function escuchar(historial: Turno[]) {
    const C = ClaseReconocedor();
    if (!C) return;
    const r = new C();
    r.lang = 'es-AR'; r.interimResults = false; r.continuous = false;
    r.onresult = (e) => { const t = e.results[0]?.[0]?.transcript || ''; if (t) decir(t, historial); };
    r.onend = () => setEscuchando(false);
    r.onerror = (e) => { setEscuchando(false); if (e.error !== 'no-speech') avisar('No pude usar el micrófono (revisá el permiso del navegador)', 'error'); };
    rec.current = r;
    setEscuchando(true);
    r.start();
  }

  async function analizar(h = charla) {
    try { setAnalisis(await llamador.analizar({ ...base(), historial: h })); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Tarjeta titulo="Probar el agente (sin discar)">
        <div className="space-y-3">
          <Campo t="Campaña">
            <select className={input} value={campaniaId} onChange={(e) => setCampaniaId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Sin campaña (guion automático)</option>
              {res.campanias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
          {!campaniaId && <Campo t="Objetivo"><select className={input} value={objetivo} onChange={(e) => setObjetivo(e.target.value)}>{res.objetivos.map((o) => <option key={o.key} value={o.key}>{o.nombre}</option>)}</select></Campo>}
          <p className="text-xs font-medium text-gray-600">Datos del lead de ejemplo</p>
          <Campo t="Nombre"><input className={input} value={contacto.nombre} onChange={(e) => setContacto({ ...contacto, nombre: e.target.value })} /></Campo>
          <Campo t="Qué consultó"><input className={input} value={contacto.consulta} onChange={(e) => setContacto({ ...contacto, consulta: e.target.value })} /></Campo>
          <Campo t="Cuándo"><input className={input} value={contacto.cuando} onChange={(e) => setContacto({ ...contacto, cuando: e.target.value })} placeholder="hace dos meses" /></Campo>
          <Campo t="Con quién habló"><input className={input} value={contacto.con_quien} onChange={(e) => setContacto({ ...contacto, con_quien: e.target.value })} /></Campo>
          {hayVoz
            ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={voz} onChange={(e) => setVoz(e.target.checked)} /> Por voz (micrófono y parlante del navegador)</label>
            : <p className="text-xs text-gray-500">Para probar por voz usá Chrome o Edge.</p>}
          <Boton onClick={empezar} disabled={pensando}>{charla.length ? 'Empezar de nuevo' : 'Empezar la llamada'}</Boton>
          <p className="text-xs text-gray-500">La voz del navegador es solo para probar la charla: en las llamadas reales se usa la voz elegida en la campaña.</p>
        </div>
      </Tarjeta>
      <div className="space-y-3 lg:col-span-2">
        <Tarjeta titulo="Llamada simulada">
          <div className="h-[420px] space-y-2 overflow-y-auto rounded-lg bg-gray-50 p-3">
            {!charla.length && <p className="text-sm text-gray-500">Tocá “Empezar la llamada”: el agente atiende como en una llamada real.</p>}
            {charla.map((m, i) => (
              <div key={i} className={`flex ${m.rol === 'persona' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.rol === 'persona' ? 'bg-blue-600 text-white' : 'border border-gray-200 bg-white text-gray-900'}`}>{m.texto}</div>
              </div>
            ))}
            {pensando && <p className="text-xs text-gray-500">El agente está respondiendo…</p>}
            {fin && <Aviso>{fin}</Aviso>}
            <div ref={abajo} />
          </div>
          {charla.length > 0 && !fin && (
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); decir(texto); }}>
              <input className={input} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Lo que dice la persona…" disabled={pensando} />
              {voz && hayVoz && <Boton variante="secundario" disabled={pensando || escuchando} onClick={() => escuchar(charla)}>{escuchando ? '🎙️ Escuchando…' : '🎙️ Hablar'}</Boton>}
              <Boton type="submit" disabled={pensando || !texto.trim()}>Decir</Boton>
              <Boton variante="secundario" disabled={pensando} onClick={() => { setFin('Cortaste la llamada.'); analizar(); }}>Cortar</Boton>
            </form>
          )}
          {alertas.map((a, i) => <div key={i} className="mt-2"><Aviso tipo="error">{a}</Aviso></div>)}
        </Tarjeta>
        {analisis && (
          <Tarjeta titulo="Así quedaría en el CRM">
            <div className="space-y-1 text-sm">
              <p><b>Resultado:</b> <Chip c="bg-blue-100 text-blue-800">{analisis.resultado_texto}</Chip>{analisis.puntaje != null && <> · interés {analisis.puntaje}/100</>}</p>
              {analisis.resumen && <p><b>Resumen:</b> {analisis.resumen}</p>}
              {analisis.volver_fecha && <p><b>Volver a llamar:</b> {analisis.volver_fecha}</p>}
              <p className="text-gray-600">{analisis.tarea_para_vendedor ? 'Se crea una tarea para el vendedor.' : 'Sin tarea para el vendedor.'}{analisis.acepta_whatsapp ? ' La charla sigue por WhatsApp con el bot.' : ''}</p>
            </div>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
