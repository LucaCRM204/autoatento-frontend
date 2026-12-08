import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Tooltips de toda la app: cualquier elemento con data-tip="Texto" lo muestra al pasar el mouse
 * o al llegar con el teclado. Va en una capa fija (no lo corta el scroll horizontal de las tablas)
 * y se acomoda para no salirse de la pantalla. En pantallas táctiles no aparece (no hay hover).
 * El texto también tiene que ir en aria-label para los lectores de pantalla.
 */
type Tip = { texto: string; x: number; y: number; arriba: boolean };

const SEL = '[data-tip]';
const MARGEN = 8;

function calcular(el: HTMLElement): Tip | null {
  const texto = el.getAttribute('data-tip');
  if (!texto) return null;
  const r = el.getBoundingClientRect();
  const arriba = r.top > 44;
  return { texto, x: r.left + r.width / 2, y: arriba ? r.top - 6 : r.bottom + 6, arriba };
}

export default function TooltipGlobal() {
  const [tip, setTip] = useState<Tip | null>(null);
  const [ancho, setAncho] = useState(0);

  useEffect(() => {
    let actual: HTMLElement | null = null;
    const mostrar = (el: HTMLElement | null) => {
      actual = el;
      setTip(el ? calcular(el) : null);
    };
    const sobre = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = (e.target as HTMLElement | null)?.closest?.(SEL) as HTMLElement | null;
      if (el !== actual) mostrar(el);
    };
    const foco = (e: FocusEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(SEL) as HTMLElement | null;
      if (el && el.matches(':focus-visible')) mostrar(el);
    };
    const salir = () => mostrar(null);
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') salir(); };
    // Con scroll el tooltip acompaña al elemento (si salió de la pantalla, se va)
    const mover = () => {
      if (!actual) return;
      const r = actual.getBoundingClientRect();
      if (!actual.isConnected || r.bottom < 0 || r.top > window.innerHeight) return salir();
      setTip(calcular(actual));
    };
    document.addEventListener('pointerover', sobre);
    document.addEventListener('focusin', foco);
    document.addEventListener('focusout', salir);
    document.addEventListener('pointerdown', salir);
    document.addEventListener('keydown', tecla);
    window.addEventListener('scroll', mover, true);
    window.addEventListener('resize', salir);
    return () => {
      document.removeEventListener('pointerover', sobre);
      document.removeEventListener('focusin', foco);
      document.removeEventListener('focusout', salir);
      document.removeEventListener('pointerdown', salir);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('scroll', mover, true);
      window.removeEventListener('resize', salir);
    };
  }, []);

  if (!tip) return null;
  const max = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const izquierda = Math.min(Math.max(MARGEN, tip.x - ancho / 2), max - ancho - MARGEN);
  return createPortal(
    <div
      role="tooltip"
      ref={(n) => { if (n && n.offsetWidth !== ancho) setAncho(n.offsetWidth); }}
      style={{ left: izquierda, top: tip.y, transform: tip.arriba ? 'translateY(-100%)' : undefined, visibility: ancho ? 'visible' : 'hidden' }}
      className="pointer-events-none fixed z-[100] max-w-[16rem] rounded-md bg-gray-900 px-2 py-1 text-xs font-medium text-white shadow-lg"
    >
      {tip.texto}
    </div>,
    document.body,
  );
}
