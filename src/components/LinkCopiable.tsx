import { useState } from 'react';
import Dialogo from '../ui/Dialogo';

/**
 * Link de invitación o de recuperación de contraseña para copiar y mandar a
 * mano (por WhatsApp, por ejemplo). Se muestra cuando el email no salió:
 * mientras Sando Call no tenga el envío de emails configurado, o si falló.
 */

async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Sin permiso de portapapeles (o http): selección + execCommand
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}

export function LinkCopiable({ link, ayuda }: { link: string; ayuda?: string }) {
  const [estado, setEstado] = useState<'' | 'ok' | 'error'>('');
  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="flex-1 min-w-0 px-3 py-2 text-xs font-mono border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
          aria-label="Link"
        />
        <button
          type="button"
          onClick={async () => setEstado((await copiar(link)) ? 'ok' : 'error')}
          className="shrink-0 px-3 py-2 text-sm font-medium rounded-lg bg-gray-900 text-white hover:bg-gray-700"
        >
          {estado === 'ok' ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      {estado === 'error' && <p className="text-xs text-red-600">No se pudo copiar: seleccioná el link y copialo a mano.</p>}
      {ayuda && <p className="text-xs text-gray-500">{ayuda}</p>}
    </div>
  );
}

export type Opciones = { titulo: string; mensaje: string; link: string; ayuda?: string };

export function DialogoLink({ titulo, mensaje, link, ayuda, cerrar }: Opciones & { cerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4" onClick={cerrar}>
      <Dialogo onClose={cerrar} etiqueta={titulo} className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-gray-900">{titulo}</h2>
        <p className="text-sm text-gray-600">{mensaje}</p>
        <LinkCopiable link={link} ayuda={ayuda} />
        <div className="flex justify-end">
          <button type="button" onClick={cerrar} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Listo</button>
        </div>
      </Dialogo>
    </div>
  );
}
