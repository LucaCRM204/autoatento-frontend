/**
 * Rutas del frontend compartido.
 *
 * Mientras no haya dominio propio, todos los clientes entran por el mismo
 * host (pymeatenta-app.vercel.app) y el tenant va en el path:
 *   https://pymeatenta-app.vercel.app/t/<slug>/...
 * Con subdominio (<slug>.pymeatenta.com.ar) o dominio propio del cliente, el
 * tenant sale del host y el path queda sin /t/<slug>.
 */
const RE = /^\/t\/([a-z0-9][a-z0-9-]{0,59})(\/.*)?$/i;

/** Slug que viene en el path (/t/<slug>), o null. */
export function slugDePath(pathname = window.location.pathname): string | null {
  const m = RE.exec(pathname);
  return m ? m[1].toLowerCase() : null;
}

/** Path dentro del CRM, sin el prefijo /t/<slug>: "/restablecer", "/". */
export function rutaInterna(pathname = window.location.pathname): string {
  const m = RE.exec(pathname);
  return m ? m[2] || '/' : pathname || '/';
}

/** Prefijo para armar links dentro del CRM del tenant actual ("/t/<slug>" o ""). */
export function prefijoTenant(pathname = window.location.pathname): string {
  const s = slugDePath(pathname);
  return s ? `/t/${s}` : '';
}

/** Navega a una ruta del CRM conservando el prefijo /t/<slug>. */
export function irA(ruta: string) {
  const destino = `${prefijoTenant()}${ruta.startsWith('/') ? ruta : `/${ruta}`}`;
  window.history.pushState(null, '', destino);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/**
 * Alias de la cuenta de la plataforma: /t/sandocall (y /t/sando-call) llevan a /t/pymeatenta, que sigue
 * siendo el slug real (no se cambia para no tener que reconectar nada).
 */
export const ALIAS_SLUG: Record<string, string> = { sandocall: 'pymeatenta', 'sando-call': 'pymeatenta' };

/** Si el path usa un alias, la URL equivalente con el slug real (para redirigir); si no, null. */
export function destinoAlias(loc: { pathname: string; search?: string; hash?: string } = window.location): string | null {
  const m = RE.exec(loc.pathname);
  const real = m && ALIAS_SLUG[m[1].toLowerCase()];
  return real ? `/t/${real}${m[2] || ''}${loc.search || ''}${loc.hash || ''}` : null;
}

/** Último tenant usado en este navegador (para el host compartido sin /t/<slug>). */
export const ULTIMO_TENANT = 'pa_ultimo_tenant';
