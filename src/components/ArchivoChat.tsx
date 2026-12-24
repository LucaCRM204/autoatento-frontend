/**
 * Foto, audio, video o archivo de una charla de WhatsApp. Se pide con la sesión del usuario (no hay links
 * públicos): el backend solo lo entrega a quien puede ver ese lead.
 */
import { useEffect, useState } from 'react';
import { Download, FileText, Play, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { avisar } from '../ui/avisos';

// Lo ya bajado se guarda mientras la página está abierta (la charla se actualiza cada pocos segundos)
const bajados = new Map<string, Promise<{ url: string; tipo: string }>>();
function bajar(ruta: string) {
  let p = bajados.get(ruta);
  if (!p) {
    p = api.get(ruta, { responseType: 'blob', timeout: 90000 }).then((r) => ({ url: URL.createObjectURL(r.data as Blob), tipo: (r.data as Blob).type }));
    p.catch(() => bajados.delete(ruta));
    bajados.set(ruta, p);
  }
  return p;
}

const NOMBRE: Record<string, string> = { image: 'la foto', audio: 'el audio', video: 'el video', document: 'el archivo' };

export default function ArchivoChat({ ruta, tipo, nombre, grande }: { ruta: string; tipo: 'image' | 'audio' | 'video' | 'document'; nombre?: string; grande?: boolean }) {
  const alAbrir = tipo === 'image' || tipo === 'audio'; // videos y archivos se bajan cuando los piden
  const [listo, setListo] = useState<{ url: string; tipo: string } | null>(null);
  const [estado, setEstado] = useState<'quieto' | 'bajando' | 'error'>(alAbrir ? 'bajando' : 'quieto');

  const traer = async () => {
    setEstado('bajando');
    try { const x = await bajar(ruta); setListo(x); setEstado('quieto'); return x; } catch { setEstado('error'); return null; }
  };
  useEffect(() => { if (alAbrir) traer(); }, [ruta]); // eslint-disable-line react-hooks/exhaustive-deps

  if (tipo === 'document') {
    const abrir = async () => {
      const x = listo || await traer();
      if (!x) { avisar('No se pudo abrir el archivo', 'error'); return; }
      const a = document.createElement('a');
      a.href = x.url;
      // Solo el PDF se abre en el navegador; lo demás se descarga
      if (x.tipo === 'application/pdf') { a.target = '_blank'; a.rel = 'noopener'; } else a.download = nombre || 'archivo';
      a.click();
    };
    return (
      <button type="button" onClick={abrir} disabled={estado === 'bajando'} className="mb-1 flex max-w-full items-center gap-2 rounded border border-gray-200 bg-gray-50 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100">
        <FileText size={16} className="shrink-0" /><span className="min-w-0 break-words">{nombre || 'Abrir archivo'}</span>
        {estado === 'bajando' ? <RefreshCw size={14} className="shrink-0 animate-spin" /> : <Download size={14} className="shrink-0" />}
      </button>
    );
  }
  if (estado === 'error') {
    return <button type="button" onClick={traer} className="mb-1 text-sm text-red-700 underline">No se pudo cargar {NOMBRE[tipo]}. Tocá para reintentar</button>;
  }
  if (tipo === 'video' && !listo) {
    return (
      <button type="button" onClick={traer} disabled={estado === 'bajando'} className="mb-1 flex h-32 w-56 max-w-full items-center justify-center gap-2 rounded bg-gray-800 text-sm text-white hover:bg-gray-700">
        {estado === 'bajando' ? <><RefreshCw size={18} className="animate-spin" /> Cargando…</> : <><Play size={18} /> Ver video</>}
      </button>
    );
  }
  if (!listo) return <p className="mb-1 flex items-center gap-2 text-sm text-gray-600" role="status"><RefreshCw size={14} className="animate-spin" /> Cargando {NOMBRE[tipo]}…</p>;
  if (tipo === 'image') {
    return (
      <a href={listo.url} target="_blank" rel="noopener noreferrer" className="mb-1 block">
        <img src={listo.url} alt="Foto del chat" className={`max-w-full rounded ${grande ? 'max-h-96' : 'max-h-60'}`} />
      </a>
    );
  }
  if (tipo === 'audio') return <audio controls src={listo.url} className="mb-1 w-64 max-w-full" aria-label="Audio del chat" />;
  return <video controls autoPlay src={listo.url} className={`mb-1 max-w-full rounded ${grande ? 'max-h-96' : 'max-h-60'}`} aria-label="Video del chat" />;
}
