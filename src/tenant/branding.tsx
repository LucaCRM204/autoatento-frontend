/**
 * Piezas de marca.
 *   - BrandMark: logo del tenant (o sus iniciales). Es lo que ven los usuarios del cliente.
 *   - LogoSandoCall / WordmarkSandoCall / PoweredBy: marca de la plataforma ("con tecnología de Sando Call").
 */
import type { TenantInfo } from './store';

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || 'S') + (partes[1]?.[0] || '')).toUpperCase();
}

export function BrandMark({ tenant, size = 40 }: { tenant: TenantInfo; size?: number }) {
  const nombre = tenant.branding?.nombre || tenant.nombre || 'Sando Call';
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

/** Isotipo de Sando Call (auriculares sobre azul), redondeado. */
export function LogoSandoCall({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <img src="/sando-mark.png" width={size} height={size} alt="" aria-hidden="true"
      className={`shrink-0 object-cover ${className}`} style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }} />
  );
}

/** Logo en texto: "Sando" en tinta + "Call" con el degradé de marca, en Syne 800. */
export function WordmarkSandoCall({ className = '', isotipo = true, size = 28 }: { className?: string; isotipo?: boolean; size?: number }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {isotipo && <LogoSandoCall size={size} />}
      <span className="font-display font-extrabold tracking-tight text-[#080E1E] leading-none" style={{ fontSize: size * 0.68 }}>
        Sando <span className="sando-degrade-texto">Call</span>
      </span>
    </span>
  );
}

/**
 * "con tecnología de Sando Call"; con `producto` (ej. Atiendex), "Atiendex, de Sando Call".
 * El prop `oscuro` queda por compatibilidad.
 */
export function PoweredBy({ className = '', producto }: { className?: string; oscuro?: boolean; producto?: string }) {
  return (
    <p className={`text-[11px] tracking-wide text-[#4C5466] inline-flex items-center gap-1.5 ${className}`}>
      <LogoSandoCall size={14} />
      {producto ? <>{producto}, de</> : 'con tecnología de'} <span className="font-semibold text-[#080E1E]">Sando <span className="sando-degrade-texto">Call</span></span>
    </p>
  );
}
