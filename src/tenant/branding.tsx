/**
 * Piezas de marca.
 *   - BrandMark: logo del tenant (o sus iniciales). Es lo que ven los usuarios del cliente.
 *   - LogoPlataforma / WordmarkPlataforma / PoweredBy: marca de la plataforma ("con tecnología de Alluma CRM").
 */
import type { TenantInfo } from './store';

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || 'S') + (partes[1]?.[0] || '')).toUpperCase();
}

export function BrandMark({ tenant, size = 40 }: { tenant: TenantInfo; size?: number }) {
  const nombre = tenant.branding?.nombre || tenant.nombre || 'Alluma CRM';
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

/** Isotipo de Alluma CRM ("A" blanca sobre azul), redondeado. */
export function LogoPlataforma({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <img src="/alluma-mark.svg" width={size} height={size} alt="" aria-hidden="true"
      className={`shrink-0 object-cover ${className}`} style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }} />
  );
}

/** Logo en texto: "Alluma" en tinta + "CRM" en el azul de la marca, en Syne 800. */
export function WordmarkPlataforma({ className = '', isotipo = true, size = 28 }: { className?: string; isotipo?: boolean; size?: number }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {isotipo && <LogoPlataforma size={size} />}
      <span className="font-display font-extrabold tracking-tight text-[#080E1E] leading-none" style={{ fontSize: size * 0.68 }}>
        Alluma <span className="text-[#1E6BFF]">CRM</span>
      </span>
    </span>
  );
}

/**
 * "con tecnología de Alluma CRM"; con `producto` (ej. Atiendex), "Atiendex".
 * El prop `oscuro` queda por compatibilidad.
 */
export function PoweredBy({ className = '', producto }: { className?: string; oscuro?: boolean; producto?: string }) {
  return (
    <p className={`text-[11px] tracking-wide text-[#4C5466] inline-flex items-center gap-1.5 ${className}`}>
      <LogoPlataforma size={14} />
      {producto ? <>{producto}, de</> : 'con tecnología de'} <span className="font-semibold text-[#080E1E]">Alluma <span className="text-[#1E6BFF]">CRM</span></span>
    </p>
  );
}
