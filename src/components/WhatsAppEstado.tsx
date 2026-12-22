/**
 * Estado de la conexión de WhatsApp del tenant (GET /api/whatsapp/estado),
 * visible en la barra lateral. Se refresca cada minuto.
 */
import { useEffect, useState } from 'react';
import { api } from '../api';

type Resumen = 'conectado' | 'desconectado' | 'esperando_qr' | 'sin_respuesta' | 'sin_configurar';
interface Estado {
  resumen: Resumen;
  conectadas: number;
  total: number;
  falta_key?: boolean;
  bot?: string;
  sesiones?: { nombre: string; telefono: string | null; estado: string; bot_activo: boolean }[];
}

const TEXTO: Record<Resumen, { label: string; punto: string; texto: string }> = {
  conectado: { label: 'WhatsApp conectado', punto: 'bg-green-500', texto: 'text-green-700' },
  desconectado: { label: 'WhatsApp desconectado', punto: 'bg-amber-500', texto: 'text-amber-700' },
  esperando_qr: { label: 'WhatsApp: falta escanear el QR', punto: 'bg-amber-500', texto: 'text-amber-700' },
  sin_respuesta: { label: 'WhatsApp sin respuesta', punto: 'bg-red-500', texto: 'text-red-600' },
  sin_configurar: { label: 'WhatsApp sin configurar', punto: 'bg-gray-400', texto: 'text-gray-500' },
};

export default function WhatsAppEstado({ onAbrir }: { onAbrir?: () => void }) {
  const [e, setE] = useState<Estado | null>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    let vivo = true;
    const cargar = () => api.get('/whatsapp/estado').then(({ data }) => vivo && setE(data)).catch(() => {});
    cargar();
    const t = setInterval(cargar, 60000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  if (!e) return null;
  const t = TEXTO[e.resumen] || TEXTO.sin_configurar;
  return (
    <div className="mt-1 text-xs">
      <button type="button" onClick={() => (e.sesiones ? setAbierto((x) => !x) : onAbrir?.())}
        className={`flex items-center gap-2 ${t.texto}`} title="Estado de WhatsApp" aria-expanded={e.sesiones ? abierto : undefined}>
        <span className={`w-2 h-2 rounded-full ${t.punto}`} />
        {t.label}{e.total > 1 && e.resumen !== 'sin_configurar' ? ` (${e.conectadas}/${e.total})` : ''}
      </button>
      {abierto && e.sesiones && (
        <div className="mt-2 space-y-1 pl-4">
          {e.resumen === 'sin_respuesta'
            ? <div className="text-red-600">El bot de WhatsApp no responde: los mensajes no se están atendiendo. Avisale al administrador de Alluma CRM.</div>
            : e.sesiones.length === 0 && <div className="text-gray-500">Todavía no hay números vinculados.</div>}
          {e.sesiones.map((s, i) => (
            <div key={i} className="flex items-center gap-2 text-gray-600">
              <span className={`w-1.5 h-1.5 rounded-full ${s.estado === 'connected' || s.estado === 'conectado' ? 'bg-green-500' : 'bg-gray-400'}`} />
              <span className="truncate">{s.nombre}{s.telefono ? ` · ${s.telefono}` : ''}</span>
            </div>
          ))}
          {e.falta_key && <div className="text-amber-700">Falta la clave del bot: avisale al administrador de Alluma CRM.</div>}
          {e.bot === 'pymeatenta' && (e.resumen === 'desconectado' || e.resumen === 'esperando_qr') && (
            <div className="text-amber-700">El bot no está respondiendo los WhatsApp. Escribile al administrador de Alluma CRM para volver a vincular el número (se escanea un QR).</div>
          )}
          {onAbrir && <button type="button" onClick={onAbrir} className="text-blue-600 hover:underline">Administrar</button>}
        </div>
      )}
    </div>
  );
}
