import { createRoot } from 'react-dom/client';
import { DialogoLink, type Opciones } from './LinkCopiable';

/** Abre un diálogo con el link y el botón para copiarlo (sin tocar el árbol de React de quien lo llama). */
export function mostrarLinkCopiable(op: Opciones) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const cerrar = () => { root.unmount(); host.remove(); };
  root.render(<DialogoLink {...op} cerrar={cerrar} />);
}

/** Textos comunes según el tipo de link. */
export const AYUDA_INVITACION = 'Mandáselo por WhatsApp o por donde quieras. Vence en 72 horas y sirve una sola vez.';
export const AYUDA_RECUPERACION = 'Mandáselo por WhatsApp o por donde quieras. Vence en 1 hora y sirve una sola vez.';
