import type { MouseEvent } from 'react';

/**
 * Abrir la ficha del lead desde una fila o tarjeta: el clic en cualquier parte que no sea un
 * control (botón, link, selector de estado, casillas, campos) abre la ficha, igual que el nombre.
 * Si el usuario estaba seleccionando texto (para copiar un teléfono, por ejemplo), no abre nada.
 */
const CONTROLES = 'a,button,input,select,textarea,label,summary,[role="button"],[role="checkbox"],[role="menuitem"],[contenteditable="true"],[data-no-ficha]';

export function clicEnFila(e: MouseEvent<HTMLElement>, abrir: () => void) {
  if (e.defaultPrevented || e.button !== 0) return;
  const destino = e.target as HTMLElement | null;
  // Solo lo que está dentro de la fila (los modales con portal también burbujean por React)
  if (!destino || !e.currentTarget.contains(destino)) return;
  const control = destino.closest(CONTROLES);
  if (control && control !== e.currentTarget && e.currentTarget.contains(control)) return;
  if (window.getSelection()?.toString()) return;
  abrir();
}

/** Clases de la fila / tarjeta que abre la ficha. */
export const FILA_CLICABLE = 'cursor-pointer';

/** El nombre del lead, con aspecto de link. */
export const NOMBRE_LINK = 'text-left font-medium text-blue-700 underline-offset-2 hover:text-blue-900 hover:underline cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-sm';
