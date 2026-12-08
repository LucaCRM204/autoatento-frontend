/** Atiendex: piezas de interfaz (tema .atx: oscuro en la app, claro dentro del CRM). */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { X } from 'lucide-react';
import Dialogo from '../ui/Dialogo';

/** Logo de Atiendex: un globo de chat con un reloj (recepcionista 24/7). */
export function LogoAtiendex({ size = 32, conTexto = false }: { size?: number; conTexto?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
        <rect x="1" y="1" width="30" height="30" rx="9" fill="#E63946" />
        <path d="M8 11.5a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-5l-5 4v-4.4a4 4 0 0 1-2-3.6z" fill="#fff" />
        <circle cx="16" cy="14.5" r="4.2" fill="none" stroke="#E63946" strokeWidth="1.8" />
        <path d="M16 12.3v2.4l1.6 1" fill="none" stroke="#E63946" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      {conTexto && <span className="text-lg font-extrabold tracking-tight" style={{ letterSpacing: '-0.02em' }}>atiendex</span>}
    </span>
  );
}

type Variante = 'primario' | 'secundario' | 'peligro' | 'fantasma';
const VARIANTES: Record<Variante, string> = {
  primario: 'bg-atx-rojo text-white hover:bg-atx-rojo-osc border border-transparent',
  secundario: 'bg-atx-panel2 text-atx-texto hover:border-atx-rojo border border-atx-borde',
  peligro: 'bg-transparent text-atx-rojo-claro border border-atx-rojo/60 hover:bg-atx-rojo/10',
  fantasma: 'bg-transparent text-atx-suave hover:text-atx-texto border border-transparent',
};

export function Boton({ variante = 'primario', chico = false, className = '', children, ...resto }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; chico?: boolean }) {
  return (
    <button type="button" {...resto}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${chico ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5'} ${VARIANTES[variante]} ${className}`}>
      {children}
    </button>
  );
}

export function Tarjeta({ titulo, accion, children, className = '' }: { titulo?: ReactNode; accion?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-atx-borde bg-atx-panel p-4 sm:p-5 ${className}`}>
      {(titulo || accion) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {titulo && <h2 className="text-base font-bold">{titulo}</h2>}
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

export function Campo({ etiqueta, ayuda, children, htmlFor }: { etiqueta: string; ayuda?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-atx-suave">{etiqueta}</label>
      {children}
      {ayuda && <p className="text-xs text-atx-suave">{ayuda}</p>}
    </div>
  );
}

export function Interruptor({ activo, onChange, etiqueta, ayuda, disabled }: { activo: boolean; onChange: (v: boolean) => void; etiqueta: string; ayuda?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-3 py-2 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <span>
        <span className="block font-medium">{etiqueta}</span>
        {ayuda && <span className="block text-xs text-atx-suave">{ayuda}</span>}
      </span>
      <input type="checkbox" role="switch" className="sr-only peer" checked={activo} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={etiqueta} />
      <span aria-hidden="true" className={`mt-0.5 h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-atx-rojo ${activo ? 'bg-atx-rojo' : 'bg-atx-borde'}`}>
        <span className={`block h-5 w-5 rounded-full bg-white transition-transform ${activo ? 'translate-x-5' : ''}`} />
      </span>
    </label>
  );
}

/** Modal del tema (fondo oscuro, foco atrapado, Esc cierra). */
export function Modal({ titulo, onClose, children, ancho = 'max-w-lg', pie }: { titulo: string; onClose: () => void; children: ReactNode; ancho?: string; pie?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <Dialogo onClose={onClose} etiqueta={titulo}
        className={`atx-modal flex max-h-[92vh] w-full ${ancho} flex-col rounded-t-2xl border border-atx-borde bg-atx-panel text-atx-texto shadow-2xl sm:rounded-2xl`}>
        <div className="flex items-center justify-between gap-2 border-b border-atx-borde px-4 py-3">
          <h2 className="text-lg font-bold">{titulo}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-atx-suave hover:text-atx-texto" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {pie && <div className="flex flex-wrap justify-end gap-2 border-t border-atx-borde px-4 py-3">{pie}</div>}
      </Dialogo>
    </div>
  );
}

export function Vacio({ titulo, texto, accion }: { titulo: string; texto?: string; accion?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-atx-borde px-4 py-10 text-center">
      <p className="font-semibold">{titulo}</p>
      {texto && <p className="mx-auto mt-1 max-w-md text-sm text-atx-suave">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return <p className="py-8 text-center text-sm text-atx-suave" role="status">{texto}</p>;
}

export function Pestanias<T extends string>({ valor, opciones, onChange }: { valor: T; opciones: Array<{ v: T; t: string }>; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl border border-atx-borde bg-atx-panel2 p-1" role="tablist">
      {opciones.map((o) => (
        <button key={o.v} type="button" role="tab" aria-selected={valor === o.v} onClick={() => onChange(o.v)}
          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${valor === o.v ? 'bg-atx-rojo text-white' : 'text-atx-suave hover:text-atx-texto'}`}>
          {o.t}
        </button>
      ))}
    </div>
  );
}
