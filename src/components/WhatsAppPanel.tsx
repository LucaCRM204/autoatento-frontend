/**
 * ============================================
 * CHAT DE WHATSAPP DE UN LEAD (panel lateral)
 * ============================================
 * La charla en sí está en ChatWhatsApp (la usa también la ficha del lead).
 */
import { Phone, X, PhoneCall } from 'lucide-react';
import ChatWhatsApp from './ChatWhatsApp';
import { useDialogo } from '../ui/useDialogo';

type Props = {
  lead: { id: number; nombre: string; telefono: string; modelo?: string };
  onClose: () => void;
  /** Ya no se usa: el chat va por el backend del CRM. */
  waApiUrl?: string;
};

export default function WhatsAppPanel({ lead, onClose }: Props) {
  const ref = useDialogo<HTMLDivElement>(onClose);
  const cleanPhone = (tel: string) => tel.replace(/\D/g, '');
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-end z-50" onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={`WhatsApp con ${lead.nombre}`}
        className="w-full max-w-lg bg-white flex flex-col h-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="bg-green-600 text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center text-white font-bold text-lg shrink-0">
              {lead.nombre?.[0]?.toUpperCase() || '?'}
            </div>
            <div className="min-w-0">
              <p className="font-semibold truncate">{lead.nombre}</p>
              <p className="text-green-100 text-xs flex items-center gap-1">
                <Phone size={10} /> {lead.telefono}
                {lead.modelo && <span className="ml-1">• {lead.modelo}</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a href={`tel:${cleanPhone(lead.telefono)}`} className="p-2 hover:bg-green-500 rounded-lg transition-colors" title="Llamar por teléfono" aria-label="Llamar por teléfono">
              <PhoneCall size={20} />
            </a>
            <button onClick={onClose} className="p-2 hover:bg-green-500 rounded-lg transition-colors" aria-label="Cerrar">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0">
          <ChatWhatsApp leadId={lead.id} />
        </div>
      </div>
    </div>
  );
}
