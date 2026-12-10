/** Piezas chicas de las pantallas de Sando Call · Llamadas con IA (tema claro del CRM). */
import type { ReactNode, ButtonHTMLAttributes } from 'react';

export function Tarjeta({ titulo, children, extra }: { titulo?: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      {(titulo || extra) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold text-gray-900">{titulo}</h3>{extra}</div>}
      {children}
    </section>
  );
}

export function Boton({ variante = 'primario', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'peligro' }) {
  const c = {
    primario: 'bg-blue-600 text-white hover:bg-blue-700',
    secundario: 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-50',
    peligro: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
  }[variante];
  return <button type="button" {...p} className={`rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${c} ${className}`} />;
}

export function Dato({ t, v, sub }: { t: string; v: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
      <div className="text-xs text-gray-500">{t}</div>
      <div className="text-lg font-semibold text-gray-900">{v}</div>
      {sub && <div className="text-xs text-gray-500">{sub}</div>}
    </div>
  );
}

export function Chip({ c, children }: { c: string; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{children}</span>;
}

export function Campo({ t, ayuda, children }: { t: string; ayuda?: ReactNode; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-gray-700">{t}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-gray-500">{ayuda}</span>}
    </label>
  );
}

export const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none';

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'alerta' | 'error' | 'ok'; children: ReactNode }) {
  const c = { info: 'border-blue-200 bg-blue-50 text-blue-900', alerta: 'border-amber-200 bg-amber-50 text-amber-900', error: 'border-red-200 bg-red-50 text-red-900', ok: 'border-green-200 bg-green-50 text-green-900' }[tipo];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${c}`}>{children}</div>;
}
