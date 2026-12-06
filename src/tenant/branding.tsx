/**
 * Piezas de marca.
 *   - BrandMark: logo del tenant (o sus iniciales). Es lo que ven los usuarios del cliente.
 *   - LogoPymeAtenta / PoweredBy: marca de la plataforma ("con tecnología de PymeAtenta").
 */
import type { TenantInfo } from './store';

export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || 'P') + (partes[1]?.[0] || '')).toUpperCase();
}

export function BrandMark({ tenant, size = 40 }: { tenant: TenantInfo; size?: number }) {
  const nombre = tenant.branding?.nombre || tenant.nombre || 'PymeAtenta';
  if (tenant.branding?.logo_url) {
    return (
      <img src={tenant.branding.logo_url} alt={nombre} style={{ height: size, maxWidth: size * 3 }}
        className="object-contain rounded" />
    );
  }
  return (
    <div
      className="rounded-xl flex items-center justify-center text-white font-semibold shrink-0"
      style={{ width: size, height: size, background: 'var(--color-primario)', fontSize: size * 0.4 }}
      aria-label={nombre}
    >
      {iniciales(nombre)}
    </div>
  );
}

/** Logo de PymeAtenta (globo de chat con check y punto naranja). */
export function LogoPymeAtenta({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30" width={size} height={size} className={className} aria-hidden="true">
      <path d="M4 8a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5h-7l-6 5v-5.4A5 5 0 0 1 4 15z" fill="#0d0e10" />
      <path d="M9.5 11.5l3 3 5.5-6" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="5.5" r="4.5" fill="#ff4f00" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

/** "con tecnología de PymeAtenta" (el prop `oscuro` queda por compatibilidad). */
export function PoweredBy({ className = '' }: { className?: string; oscuro?: boolean }) {
  return (
    <p className={`text-[11px] tracking-wide text-[#555960] inline-flex items-center gap-1.5 ${className}`}>
      <LogoPymeAtenta size={14} />
      con tecnología de <span className="font-semibold text-[#0d0e10]">PymeAtenta</span>
    </p>
  );
}
