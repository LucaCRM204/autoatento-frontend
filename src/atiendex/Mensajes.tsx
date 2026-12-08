/**
 * Mensajes: las charlas de WhatsApp del negocio. Si alguien del equipo contesta desde acá (o desde
 * el celular del negocio), el bot se calla en ESA charla; vuelve solo después de unas horas sin
 * mensajes del equipo (Configuración > Reglas) o con el botón "Reactivar bot".
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Search, Send } from 'lucide-react';
import { agenda, type Charla, type Conversacion } from './api';
import { cuando, telLindo } from './formato';
import { Boton, Cargando, Vacio } from './ui';
import { avisar, mensajeDeError } from '../ui/avisos';

const horaMsg = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};
const MOTIVO: Record<string, string> = { vendedor: 'contestó alguien del equipo, desde acá o desde el celular del negocio', derivado: 'pidió hablar con una persona', spam: 'parecía spam', baja: 'pidió que no le escriban' };

export default function Mensajes({ telInicial, onTelUsado }: { telInicial?: string | null; onTelUsado?: () => void }) {
  const [q, setQ] = useState('');
  const [charlas, setCharlas] = useState<Charla[] | null>(null);
  const [tel, setTel] = useState<string | null>(telInicial || null);
  const cargar = useCallback(async () => {
    try { setCharlas((await agenda.charlas(q.trim())).charlas); } catch (e) { avisar(mensajeDeError(e, 'No se pudieron cargar los mensajes'), 'error'); }
  }, [q]);
  useEffect(() => { const t = window.setTimeout(cargar, 200); const i = window.setInterval(cargar, 20000); return () => { window.clearTimeout(t); window.clearInterval(i); }; }, [cargar]);
  useEffect(() => { if (telInicial) { setTel(telInicial); onTelUsado?.(); } }, [telInicial, onTelUsado]);

  return (
    <div className="grid min-h-[70vh] overflow-hidden rounded-2xl border border-atx-borde bg-atx-panel md:grid-cols-[320px,1fr]">
      <div className={`${tel ? 'hidden md:flex' : 'flex'} min-h-0 flex-col border-r border-atx-borde`}>
        <div className="border-b border-atx-borde p-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-atx-suave" aria-hidden="true" />
            <input className="atx-campo !pl-9" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar charlas" />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!charlas ? <Cargando /> : !charlas.length ? <div className="p-4"><Vacio titulo="Sin mensajes todavía" texto="Cuando los clientes le escriban al WhatsApp del negocio, las charlas aparecen acá." /></div> : (
            <ul>
              {charlas.map((c) => (
                <li key={c.telefono}>
                  <button type="button" onClick={() => setTel(c.telefono)} className={`w-full border-b border-atx-borde px-3 py-2.5 text-left hover:bg-atx-panel2 ${tel === c.telefono ? 'bg-atx-panel2' : ''}`}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{c.nombre || telLindo(c.telefono)}{c.prueba ? ' · prueba' : ''}</span>
                      <span className="shrink-0 text-[11px] text-atx-suave">{horaMsg(c.ultimo_at)}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-sm text-atx-suave">
                      {!c.bot_activo && <span className="rounded bg-atx-aviso/20 px-1 text-[10px] font-semibold text-atx-aviso">BOT EN PAUSA</span>}
                      <span className="truncate">{c.ultimo_dir === 'out' ? 'Vos: ' : ''}{c.ultimo || '(archivo)'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className={`${tel ? 'flex' : 'hidden md:flex'} min-h-0 flex-col`}>
        {tel ? <Charla tel={tel} onVolver={() => setTel(null)} onCambio={cargar} /> : <div className="m-auto p-6 text-sm text-atx-suave">Elegí una charla</div>}
      </div>
    </div>
  );
}

function Charla({ tel, onVolver, onCambio }: { tel: string; onVolver: () => void; onCambio: () => void }) {
  const [c, setC] = useState<Conversacion | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const cargar = useCallback(async () => {
    try { setC(await agenda.charla(tel)); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  }, [tel]);
  useEffect(() => { setC(null); cargar(); const i = window.setInterval(cargar, 8000); return () => window.clearInterval(i); }, [cargar]);
  const n = c?.mensajes.length ?? 0;
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }); }, [n]);
  const prueba = tel.startsWith('549110000');

  const enviar = async () => {
    const t = texto.trim();
    if (!t) return;
    setEnviando(true);
    try { await agenda.enviar(tel, t); setTexto(''); await cargar(); onCambio(); } catch (e) { avisar(mensajeDeError(e, 'No se pudo enviar'), 'error'); } finally { setEnviando(false); }
  };
  const bot = async (activo: boolean) => {
    try { await agenda.botEnCharla(tel, activo); avisar(activo ? 'El bot vuelve a contestar en esta charla' : 'Bot en pausa en esta charla', 'ok'); cargar(); onCambio(); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-atx-borde px-3 py-2">
        <button type="button" onClick={onVolver} className="rounded-lg p-1.5 md:hidden" aria-label="Volver a la lista"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{c?.nombre || telLindo(tel)}</div>
          <div className="atx-mono text-xs text-atx-suave">{telLindo(tel)}{c?.proximos.length ? ` · próximo turno ${cuando(c.proximos[0].inicio)}` : ''}</div>
        </div>
        {c && (c.bot_activo
          ? <Boton variante="secundario" chico onClick={() => bot(false)}><Bot size={16} /> Pausar bot</Boton>
          : <Boton chico onClick={() => bot(true)} disabled={c.baja}><Bot size={16} /> Reactivar bot</Boton>)}
      </div>
      {c && !c.bot_activo && <p className="border-b border-atx-borde bg-atx-aviso/10 px-3 py-1.5 text-xs">El bot no contesta en esta charla{c.pausa_motivo && MOTIVO[c.pausa_motivo] ? ` (${MOTIVO[c.pausa_motivo]})` : ''}.</p>}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {!c ? <Cargando /> : c.mensajes.map((m) => (
          <div key={m.id} className={`flex ${m.direccion === 'out' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${m.direccion === 'out' ? 'rounded-br-sm bg-atx-rojo/90 text-white' : 'rounded-bl-sm bg-atx-panel2'}`}>
              {m.media && (m.media.tipo.startsWith('image') ? <img src={m.media.url} alt="Imagen" className="mb-1 max-h-60 rounded-lg" /> : <a href={m.media.url} target="_blank" rel="noreferrer" className="mb-1 block underline">Archivo ({m.media.tipo})</a>)}
              {m.texto}
              <span className="mt-0.5 block text-right text-[10px] opacity-70">{m.direccion === 'out' ? (m.enviado_por === 'bot' ? 'Bot · ' : 'Equipo · ') : ''}{horaMsg(m.at)}</span>
            </div>
          </div>
        ))}
        <div ref={fin} />
      </div>
      <div className="flex items-end gap-2 border-t border-atx-borde p-2">
        <textarea className="atx-campo min-h-[44px] flex-1 resize-none" rows={1} placeholder={prueba ? 'Charla de prueba: escribí desde "Probar el bot"' : 'Escribí un mensaje (el bot se pausa en esta charla)'}
          value={texto} disabled={prueba} onChange={(e) => setTexto(e.target.value)} aria-label="Mensaje"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
        <Boton onClick={enviar} disabled={enviando || !texto.trim() || prueba} aria-label="Enviar"><Send size={18} /></Boton>
      </div>
    </>
  );
}
