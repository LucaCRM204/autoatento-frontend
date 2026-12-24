/**
 * Charla de WhatsApp de un lead: mensajes, adjuntos, quién atiende y caja para
 * responder. La usan el panel lateral (WhatsAppPanel) y la ficha del lead.
 *
 * Lee de /api/whatsapp/leads/:id (backend del CRM, que la busca en la base por
 * lead_id o teléfono). Los mensajes salen por el bot desde el número del
 * vendedor; si el bot estaba atendiendo, al escribir el vendedor toma la charla.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { Send, Bot, User, Ban, RefreshCw, CheckCheck, MessageCircle, Paperclip, Mic, Square, X } from 'lucide-react';
import { api } from '../api';
import { avisar, mensajeDeError } from '../ui/avisos';
import ArchivoChat from './ArchivoChat';

export type MensajeWA = {
  id: number;
  phone?: string;
  session_id?: string;
  direction: 'in' | 'out';
  sent_by?: 'cliente' | 'bot' | 'vendedor' | 'agente' | null;
  message: string | null;
  media_type?: string | null;
  media_url?: string | null;
  timestamp?: number | string | null;
  created_at: string;
};

type Conversation = {
  phone: string;
  nombre: string | null;
  modelo: string | null;
  step: string | null;
  origen: string | null;
  vendorTakeover: boolean;
  pausaMotivo?: string | null;
  baja?: boolean;
  derivado?: boolean;
};

type Linea = { tipo: string | null; conectada: boolean | null; aviso: string | null };

const MOTIVO_PAUSA: Record<string, string> = {
  vendedor: 'respondió un vendedor', derivado: 'derivado a una persona', manual: 'lo pausó alguien del equipo',
};

const NOMBRE_ADJUNTO: Record<string, string> = {
  image: '📷 Foto', imagen: '📷 Foto', audio: '🎤 Audio', ptt: '🎤 Audio', voice: '🎤 Audio',
  video: '🎬 Video', document: '📄 Documento', documento: '📄 Documento', sticker: '🙂 Sticker', location: '📍 Ubicación',
};

const CLASE: Record<string, 'image' | 'audio' | 'video' | 'document'> = {
  image: 'image', imagen: 'image', sticker: 'image', audio: 'audio', ptt: 'audio', voice: 'audio', video: 'video', document: 'document', documento: 'document',
};
/** Lo que acompaña al adjunto: el texto de la foto, el nombre del archivo o lo que dice el audio, sin la etiqueta "[Audio]". */
const sinEtiqueta = (m: MensajeWA) => (m.media_type ? (m.message || '').replace(/^\[(Audio|Imagen|Video|Archivo)\]\s*/, '') : m.message || '');

/** Foto, audio, video o documento de un mensaje. */
export function Adjunto({ msg, grande = false }: { msg: MensajeWA; grande?: boolean }) {
  if (!msg.media_type) return null;
  const tipo = msg.media_type.toLowerCase();
  const clase = CLASE[tipo];
  if (clase && msg.media_url?.startsWith('/')) {
    return <ArchivoChat ruta={msg.media_url} tipo={clase} grande={grande} nombre={clase === 'document' ? sinEtiqueta(msg) || undefined : undefined} />;
  }
  return <p className="text-sm text-gray-600 mb-0.5">{NOMBRE_ADJUNTO[tipo] || '📎 Archivo'} (se ve en el teléfono)</p>;
}

// Mandar por WhatsApp puede tardar más que un pedido común
const ESPERA = { timeout: 90000 };

const AUTOR: Record<string, string> = {
  bot: '🤖 Bot',
  vendedor: '👤 Vendedor',
  agente: '🤖 Agente IA',
};

function horaMensaje(m: MensajeWA) {
  const d = m.timestamp ? new Date(Number(m.timestamp)) : new Date(m.created_at);
  if (isNaN(d.getTime())) return '';
  const hoy = new Date().toDateString() === d.toDateString();
  return hoy
    ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function BurbujaMensaje({ msg, grande = false }: { msg: MensajeWA; grande?: boolean }) {
  const isOut = msg.direction === 'out';
  const clase = CLASE[(msg.media_type || '').toLowerCase()];
  const esAudio = clase === 'audio';
  // El nombre del archivo ya va en su botón
  const texto = clase === 'document' && msg.media_url ? '' : sinEtiqueta(msg);
  const autor = isOut ? AUTOR[msg.sent_by || 'bot'] || '👤 Enviado' : null;
  return (
    <div className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
      <div className={`${grande ? 'max-w-[85%] sm:max-w-[70%]' : 'max-w-[80%]'} px-3 py-2 rounded-lg shadow-sm ${
        isOut ? 'bg-green-100 text-gray-800 rounded-tr-none' : 'bg-white text-gray-800 rounded-tl-none'
      }`}>
        {autor && <p className="text-[11px] font-semibold mb-0.5 text-green-700">{autor}</p>}
        <Adjunto msg={msg} grande={grande} />
        {texto && (esAudio
          ? <p className="text-sm italic text-gray-700 whitespace-pre-wrap break-words"><span className="not-italic font-semibold">Dice: </span>{texto}</p>
          : <p className={`${grande ? 'text-[15px]' : 'text-sm'} whitespace-pre-wrap break-words`}>{texto}</p>)}
        <div className="flex items-center justify-end gap-1 mt-1">
          <span className="text-[11px] text-gray-500">{horaMensaje(msg)}</span>
          {isOut && <CheckCheck size={12} className="text-blue-400" />}
        </div>
      </div>
    </div>
  );
}

type Props = {
  leadId: number;
  /** En la ficha la charla se ve más grande. */
  grande?: boolean;
  /** Se llama después de mandar un mensaje (la ficha recarga su historial). */
  onEnviado?: () => void;
  /** Mensajes que ya trajo la ficha: se muestran al instante y después se actualizan solos. */
  iniciales?: MensajeWA[];
};

export default function ChatWhatsApp({ leadId, grande = false, onEnviado, iniciales }: Props) {
  const [messages, setMessages] = useState<MensajeWA[]>(() => iniciales || []);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(!iniciales);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [puedeAudio, setPuedeAudio] = useState(false);
  const [linea, setLinea] = useState<Linea | null>(null);
  const [grabando, setGrabando] = useState(0); // segundos; 0 = no está grabando
  const grabadorRef = useRef<MediaRecorder | null>(null);
  const partesRef = useRef<Blob[]>([]);
  const relojRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const listaRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cantidadRef = useRef(0);

  const loadChat = useCallback(async () => {
    try {
      const res = await api.get(`/whatsapp/leads/${leadId}`);
      setConversation(res.data.conversation || null);
      setPuedeAudio(!!res.data.puedeAudio);
      setLinea(res.data.linea || null);
      const msgs: MensajeWA[] = res.data.messages || [];
      setMessages(msgs);
      setError(null);
      if (msgs.length !== cantidadRef.current) {
        cantidadRef.current = msgs.length;
        setTimeout(() => { const l = listaRef.current; if (l) l.scrollTop = l.scrollHeight; }, 50);
      }
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar la charla de WhatsApp.'));
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  // Con los mensajes de la ficha ya en pantalla: arranca abajo, en el último
  useEffect(() => { const l = listaRef.current; if (l) l.scrollTop = l.scrollHeight; }, []);

  useEffect(() => {
    cantidadRef.current = 0;
    loadChat();
    const t = setInterval(loadChat, 8000);
    return () => clearInterval(t);
  }, [loadChat]);

  const handleSend = async () => {
    const msg = newMessage.trim();
    if (!msg || sending) return;
    setSending(true);
    try {
      await api.post(`/whatsapp/leads/${leadId}/send`, { message: msg }, ESPERA);
      setNewMessage('');
      await loadChat();
      onEnviado?.();
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo enviar el mensaje'), 'error');
    } finally {
      setSending(false);
    }
  };

  const sendImage = async (file: File) => {
    if (file.size > 8 * 1024 * 1024) { avisar('La imagen pesa más de 8 MB. Elegí una más liviana.', 'error'); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { avisar('Solo se pueden mandar imágenes JPG, PNG o WEBP.', 'error'); return; }
    setSending(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1]);
        r.onerror = () => reject(new Error('No se pudo leer la imagen'));
        r.readAsDataURL(file);
      });
      await api.post(`/whatsapp/leads/${leadId}/send-image`, {
        base64,
        mimetype: file.type,
        caption: newMessage.trim() || undefined,
      }, ESPERA);
      setNewMessage('');
      await loadChat();
      onEnviado?.();
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo enviar la imagen'), 'error');
    } finally {
      setSending(false);
    }
  };

  // Audio grabado en el navegador; lo manda el bot propio de la concesionaria
  const pararReloj = () => { if (relojRef.current) clearInterval(relojRef.current); relojRef.current = null; };
  useEffect(() => () => { pararReloj(); grabadorRef.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const empezarAudio = async () => {
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) { avisar('Este navegador no permite grabar audios. Probá con Chrome.', 'error'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      partesRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) partesRef.current.push(e.data); };
      grabadorRef.current = rec;
      rec.start();
      setGrabando(1);
      const inicio = Date.now();
      relojRef.current = setInterval(() => setGrabando(Math.max(1, Math.round((Date.now() - inicio) / 1000))), 500);
    } catch {
      avisar('No se pudo usar el micrófono. Revisá el permiso del navegador.', 'error');
    }
  };

  const terminarAudio = (mandar: boolean) => {
    const rec = grabadorRef.current;
    pararReloj();
    setGrabando(0);
    if (!rec) return;
    rec.onstop = async () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      grabadorRef.current = null;
      if (!mandar) return;
      const blob = new Blob(partesRef.current, { type: rec.mimeType || 'audio/webm' });
      if (blob.size > 10 * 1024 * 1024) { avisar('El audio es muy largo. Grabá uno más corto.', 'error'); return; }
      setSending(true);
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(',')[1]);
          r.onerror = () => reject(new Error('No se pudo leer el audio'));
          r.readAsDataURL(blob);
        });
        await api.post(`/whatsapp/leads/${leadId}/send-audio`, { base64, mimetype: blob.type }, ESPERA);
        setTimeout(loadChat, 1000);
        onEnviado?.();
      } catch (e) {
        avisar(mensajeDeError(e, 'No se pudo enviar el audio'), 'error');
      } finally {
        setSending(false);
      }
    };
    rec.stop();
  };

  const botCallado = !!conversation && (conversation.vendorTakeover || !!conversation.derivado);

  const takeover = async (vendedor: boolean) => {
    try {
      await api.post(`/whatsapp/leads/${leadId}/takeover`, { vendedor });
      await loadChat();
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo cambiar quién atiende la charla'), 'error');
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Quién atiende */}
      {conversation && (
        <div className="bg-gray-100 px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b">
          <span className="text-xs text-gray-600 flex items-center gap-1">
            {conversation.baja
              ? <><Ban size={12} className="text-red-600" /> Pidió que no le escriban más (baja)</>
              : botCallado
                ? <><User size={12} className="text-green-600" /> Bot en pausa{(() => { const m = MOTIVO_PAUSA[conversation.pausaMotivo || ''] || (conversation.derivado ? 'ya lo derivó a un asesor' : ''); return m ? ` · ${m}` : ''; })()}</>
                : <><Bot size={12} className="text-blue-500" /> Bot atendiendo</>}
          </span>
          {conversation.baja ? null : !botCallado ? (
            <button onClick={() => takeover(true)} className="text-xs bg-green-600 text-white px-3 py-1 rounded-full hover:bg-green-700">Pausar bot y atender yo</button>
          ) : (
            <button onClick={() => takeover(false)} className="text-xs bg-blue-100 text-blue-700 px-3 py-1 rounded-full hover:bg-blue-200">🤖 Volver a activar bot</button>
          )}
        </div>
      )}

      {linea?.aviso && (
        <p role="status" className={`border-b px-4 py-2 text-xs ${linea.conectada ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}>{linea.aviso}</p>
      )}

      {/* Mensajes */}
      <div ref={listaRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2" style={{ backgroundColor: '#e5ddd5' }} aria-label="Mensajes de WhatsApp">
        {loading ? (
          <div className="flex justify-center py-12" role="status" aria-label="Cargando la charla"><RefreshCw className="animate-spin text-gray-500" size={24} /></div>
        ) : error ? (
          <div className="py-12 text-center text-sm text-red-700" role="alert">{error}</div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-600 text-center px-6">
            <MessageCircle size={48} className="mb-3 opacity-30" />
            <p className="text-sm font-medium">Todavía no hay mensajes con este cliente</p>
            <p className="text-xs mt-1">Cuando el cliente escriba al WhatsApp del negocio, la charla aparece acá. Para cuidar el número, el primer mensaje lo manda el cliente.</p>
          </div>
        ) : messages.map((m) => <BurbujaMensaje key={m.id} msg={m} grande={grande} />)}
      </div>

      {/* Escribir */}
      <div className="bg-white border-t p-3">
        {grabando > 0 ? (
          <div className="flex items-center gap-2" role="status" aria-label="Grabando audio">
            <button onClick={() => terminarAudio(false)} className="p-2.5 rounded-full text-gray-600 hover:bg-gray-100" aria-label="Cancelar audio"><X size={18} /></button>
            <span className="flex flex-1 items-center gap-2 text-sm text-red-700"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
              Grabando {Math.floor(grabando / 60)}:{String(grabando % 60).padStart(2, '0')}</span>
            <button onClick={() => terminarAudio(true)} className="p-2.5 rounded-full bg-green-600 text-white hover:bg-green-700" aria-label="Terminar y enviar audio"><Square size={18} /></button>
          </div>
        ) : (
        <div className="flex items-center gap-2">
          <input type="file" ref={fileInputRef} accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) sendImage(f); e.target.value = ''; }} />
          <button onClick={() => fileInputRef.current?.click()} disabled={sending}
            className="p-2.5 rounded-full text-gray-600 hover:bg-gray-100 disabled:opacity-50" title="Enviar imagen (lo que escribas va como texto de la foto)" aria-label="Enviar imagen">
            <Paperclip size={18} />
          </button>
          <input type="text" placeholder="Escribí un mensaje..." aria-label="Mensaje de WhatsApp"
            value={newMessage} onChange={(e) => setNewMessage(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
            className="flex-1 min-w-0 px-4 py-2.5 border rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
            disabled={sending} />
          <button onClick={handleSend} disabled={sending || !newMessage.trim()}
            className="p-2.5 rounded-full bg-green-600 text-white hover:bg-green-700 disabled:opacity-50" aria-label="Enviar">
            {sending ? <RefreshCw size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
          {puedeAudio && (
            <button onClick={empezarAudio} disabled={sending}
              className="p-2.5 rounded-full text-gray-600 hover:bg-gray-100 disabled:opacity-50" title="Grabar un audio" aria-label="Grabar audio">
              <Mic size={18} />
            </button>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
