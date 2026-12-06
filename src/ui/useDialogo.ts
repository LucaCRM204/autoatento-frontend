import { useEffect, useRef } from 'react';
import { useEvento } from '../hooks/useEvento';

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Diálogos abiertos, el último es el de arriba (Esc y Tab solo los maneja ese). */
const pila: HTMLElement[] = [];

/**
 * Comportamiento de diálogo accesible para un modal:
 * - el foco entra al abrir (primer campo, o el diálogo mismo) y queda atrapado adentro (Tab / Shift+Tab);
 * - Esc lo cierra (si se pasa onClose);
 * - al cerrar, el foco vuelve al botón que lo abrió.
 * Devuelve la ref que va en el contenedor con role="dialog".
 */
export function useDialogo<T extends HTMLElement>(onClose?: () => void) {
  const ref = useRef<T>(null);
  const cerrar = useEvento(() => onClose?.());

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const anterior = document.activeElement as HTMLElement | null;
    pila.push(el);
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    const enfocables = () => Array.from(el.querySelectorAll<HTMLElement>(ENFOCABLES)).filter((x) => x.offsetParent !== null || x === document.activeElement);
    // Primer campo para escribir; si no hay, el diálogo (así Esc y Tab andan de entrada)
    const primero = el.querySelector<HTMLElement>('[autofocus], input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])');
    (primero || el).focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (pila[pila.length - 1] !== el) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        cerrar();
        return;
      }
      if (e.key !== 'Tab') return;
      const lista = enfocables();
      if (!lista.length) { e.preventDefault(); el.focus(); return; }
      const ini = lista[0];
      const fin = lista[lista.length - 1];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === ini || activo === el || !el.contains(activo))) { e.preventDefault(); fin.focus(); }
      else if (!e.shiftKey && (activo === fin || !el.contains(activo))) { e.preventDefault(); ini.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      const i = pila.lastIndexOf(el);
      if (i >= 0) pila.splice(i, 1);
      if (anterior && document.contains(anterior)) anterior.focus({ preventScroll: true });
    };
  }, [cerrar]);

  return ref;
}
