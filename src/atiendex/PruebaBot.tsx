/** "Probar el bot": una charla de prueba con el recepcionista, sin WhatsApp (teléfono de prueba). */
import { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { agenda } from './api';
import { Boton } from './ui';
import { avisar, mensajeDeError } from '../ui/avisos';

type Linea = { de: 'yo' | 'bot' | 'aviso'; texto: string };
const SUGERENCIAS = ['Hola, ¿cuánto sale?', 'Quiero un turno para mañana a la tarde', '¿Dónde quedan?', 'Quiero cancelar mi turno', 'Quiero hablar con una persona'];

export default function PruebaBot({ nombreBot }: { nombreBot: string }) {
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [texto, setTexto] = useState('');
  const [esperando, setEsperando] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }); }, [lineas.length, esperando]);

  const enviar = async (t = texto) => {
    const msg = t.trim();
    if (!msg || esperando) return;
    setTexto('');
    setLineas((l) => [...l, { de: 'yo', texto: msg }]);
    setEsperando(true);
    try {
      const r = await agenda.probar(msg);
      setLineas((l) => [...l, ...(r.respuestas.length ? r.respuestas.map((x) => ({ de: 'bot' as const, texto: x })) : [{ de: 'aviso' as const, texto: 'El bot no contestó (puede estar pausado en esta charla o sin respuestas de IA disponibles).' }])]);
    } catch (e) {
      setLineas((l) => [...l, { de: 'aviso', texto: mensajeDeError(e, 'No se pudo hablar con el bot. Probá de nuevo en un rato.') }]);
    } finally {
      setEsperando(false);
    }
  };
  const borrar = async () => {
    try { const r = await agenda.borrarPruebas(); setLineas([]); avisar(r.clientes || r.mensajes ? 'Borramos los turnos y la charla de prueba' : 'No había pruebas para borrar', 'ok'); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };

  return (
    <div className="flex h-[26rem] flex-col overflow-hidden rounded-2xl border border-atx-borde bg-atx-bg">
      <div className="flex items-center justify-between gap-2 border-b border-atx-borde px-3 py-2">
        <span className="text-sm"><span className="font-semibold">{nombreBot}</span> <span className="text-atx-suave">· charla de prueba</span></span>
        <Boton variante="fantasma" chico onClick={borrar} title="Borra los turnos, clientes y mensajes que se crearon probando"><Trash2 size={14} /> Borrar pruebas</Boton>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        {!lineas.length && (
          <div className="space-y-2 text-sm text-atx-suave">
            <p>Escribile como si fueras un cliente. Los turnos que saques acá quedan marcados como prueba y no cuentan en las métricas.</p>
            <div className="flex flex-wrap gap-1.5">
              {SUGERENCIAS.map((s) => <button key={s} type="button" onClick={() => enviar(s)} className="rounded-full border border-atx-borde px-2.5 py-1 text-xs hover:border-atx-rojo">{s}</button>)}
            </div>
          </div>
        )}
        {lineas.map((l, i) => (
          <div key={i} className={`flex ${l.de === 'yo' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${l.de === 'yo' ? 'rounded-br-sm bg-atx-rojo text-white' : l.de === 'bot' ? 'rounded-bl-sm bg-atx-panel2' : 'border border-atx-aviso/50 bg-atx-aviso/10 text-xs'}`}>{l.texto}</div>
          </div>
        ))}
        {esperando && <p className="text-xs text-atx-suave">{nombreBot} está escribiendo…</p>}
        <div ref={fin} />
      </div>
      <form className="flex gap-2 border-t border-atx-borde p-2" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <input className="atx-campo" placeholder="Escribí un mensaje de prueba" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Mensaje de prueba" />
        <Boton type="submit" disabled={esperando || !texto.trim()} aria-label="Enviar"><Send size={18} /></Boton>
      </form>
    </div>
  );
}
