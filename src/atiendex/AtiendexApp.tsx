/**
 * Atiendex: la app de las cuentas de turnos (producto "atiendex": agenda + bot recepcionista, sin el
 * embudo de ventas del CRM). Tema propio: fondo oscuro, rojo #E63946, Outfit + Space Mono.
 * Mismo login, sesión, cobranzas y accesos que el CRM de Sando Call.
 */
import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Bot, CalendarDays, CreditCard, LogOut, Menu, MessageCircle, Settings, Shield, Users, X } from 'lucide-react';
import { api, AVISO_LOGIN } from '../api';
import { getTenantSlug } from '../tenant/store';
import { useTenant } from '../tenant/useTenant';
import { prefijoTenant, rutaInterna } from '../tenant/rutas';
import { PoweredBy } from '../tenant/branding';
import { avisar, estadoHttp, mensajeDeError } from '../ui/avisos';
import CambiarClave from '../components/CambiarClave';
import BannerCobranza from '../components/BannerCobranza';
import MiCuentaFacturacion from '../components/MiCuentaFacturacion';
import { agenda, type Resumen } from './api';
import { Boton, Cargando, LogoAtiendex, Tarjeta } from './ui';
import Agenda from './Agenda';
import Clientes from './Clientes';
import Mensajes from './Mensajes';
import Recepcionista from './Recepcionista';
import Metricas from './Metricas';
import Configuracion from './Configuracion';
import Usuarios from './Usuarios';
import AltaAsistente from './AltaAsistente';
import { leerVueltaOAuth } from './oauth';
import { useDiaAlDia } from './useDiaAlDia';

const SESION_TENANT = 'pa_sesion_tenant'; // la misma clave que usa el CRM
type Usuario = { id: number; name: string; email: string; role: string };
type Seccion = 'agenda' | 'clientes' | 'mensajes' | 'recepcionista' | 'metricas' | 'configuracion' | 'equipo' | 'cuenta';
const GESTORES = ['owner', 'dueño', 'director', 'gerente'];

export default function AtiendexApp() {
  const { tenant, nombreMarca } = useTenant();
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cambioObligado, setCambioObligado] = useState(false);
  const [loginError, setLoginError] = useState(() => { const m = sessionStorage.getItem(AVISO_LOGIN); if (m) sessionStorage.removeItem(AVISO_LOGIN); return m || ''; });
  const [entrando, setEntrando] = useState(false);

  useEffect(() => { document.title = `${nombreMarca} · Atiendex`; }, [nombreMarca]);
  useEffect(() => {
    const on = () => setCambioObligado(true);
    window.addEventListener('pymeatenta:cambiar-clave', on);
    return () => window.removeEventListener('pymeatenta:cambiar-clave', on);
  }, []);

  const iniciar = useCallback((token: string, user: Usuario, debeCambiar = false) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem(SESION_TENANT, getTenantSlug() || '');
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
    setUsuario(user);
    setCambioObligado(debeCambiar);
  }, []);

  // Sesión guardada (recargar la página no cierra la sesión) o "entrar como dueño" desde el panel
  useEffect(() => {
    const imp = sessionStorage.getItem('aa_imp');
    if (imp) {
      sessionStorage.removeItem('aa_imp');
      try { const { token, user } = JSON.parse(imp); if (token) iniciar(token, user || { id: 0, name: 'Soporte', email: '', role: 'owner' }); } catch { avisar('El acceso de soporte no es válido o venció.', 'error'); }
      return;
    }
    const token = localStorage.getItem('token');
    const raw = localStorage.getItem('user');
    if (!token || !raw || (localStorage.getItem(SESION_TENANT) || '') !== (getTenantSlug() || '')) return;
    try { iniciar(token, JSON.parse(raw)); } catch { localStorage.removeItem('token'); localStorage.removeItem('user'); }
  }, [iniciar]);

  const entrar = async (email: string, password: string) => {
    setEntrando(true);
    try {
      const r = await api.post('/auth/login', { email, password });
      if (!r.data?.token) throw new Error('Respuesta inválida');
      setLoginError('');
      iniciar(r.data.token, r.data.user, !!r.data.debe_cambiar_clave);
    } catch (e) {
      setLoginError(estadoHttp(e) ? mensajeDeError(e, 'Email o contraseña incorrectos') : 'No hay conexión con el servidor. Revisá internet y probá de nuevo.');
    } finally {
      setEntrando(false);
    }
  };
  const salir = async () => {
    try { await api.post('/auth/logout'); } catch { /* se cierra igual */ }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = `${prefijoTenant()}/`;
  };

  if (!usuario) {
    return (
      <div className="atx flex min-h-screen items-center justify-center p-4">
        <form className="w-full max-w-sm space-y-5 rounded-3xl border border-atx-borde bg-atx-panel p-7 shadow-2xl"
          onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); entrar(String(f.get('email') || ''), String(f.get('password') || '')); }}>
          <div className="space-y-2 text-center">
            <div className="flex justify-center"><LogoAtiendex size={44} conTexto /></div>
            <h1 className="text-xl font-bold">{nombreMarca}</h1>
            <p className="text-sm text-atx-suave">Tu recepcionista 24/7</p>
          </div>
          <div className="space-y-1">
            <label htmlFor="email" className="text-sm text-atx-suave">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required className="atx-campo" placeholder="tu@email.com" />
          </div>
          <div className="space-y-1">
            <label htmlFor="password" className="text-sm text-atx-suave">Contraseña</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className="atx-campo" />
          </div>
          {loginError && <p role="alert" className="rounded-xl border border-atx-rojo/50 bg-atx-rojo/10 px-3 py-2 text-sm">{loginError}</p>}
          <Boton type="submit" className="w-full" disabled={entrando}>{entrando ? 'Entrando…' : 'Iniciar sesión'}</Boton>
          <button type="button" className="w-full text-sm text-atx-suave hover:text-atx-texto" onClick={() => { window.location.href = `${prefijoTenant()}/restablecer`; }}>¿Olvidaste tu contraseña?</button>
          <div className="flex justify-center"><span className="atx-hoja rounded-full px-3 py-1"><PoweredBy producto="Atiendex" /></span></div>
        </form>
      </div>
    );
  }

  if (cambioObligado) {
    return (
      <div className="atx flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <div className="flex items-center gap-3"><LogoAtiendex size={36} /><div><div className="font-semibold">{nombreMarca}</div><div className="text-xs text-atx-suave">{usuario.email}</div></div></div>
          <div className="atx-hoja p-6">
            <CambiarClave obligatorio onSalir={salir} onListo={(tk) => { iniciar(tk, usuario); avisar('Listo, contraseña cambiada', 'ok'); }} />
          </div>
        </div>
      </div>
    );
  }
  return <Escritorio usuario={usuario} onSalir={salir} tenantNombre={nombreMarca} tenantSlug={tenant.slug} />;
}

function Escritorio({ usuario, onSalir, tenantNombre, tenantSlug }: { usuario: Usuario; onSalir: () => void; tenantNombre: string; tenantSlug: string }) {
  const [res, setRes] = useState<Resumen | null>(null);
  const [error, setError] = useState('');
  const [seccion, setSeccion] = useState<Seccion>(() => (/^\/facturacion/.test(rutaInterna()) ? 'cuenta' : 'agenda'));
  const [menu, setMenu] = useState(false);
  const [enAlta, setEnAlta] = useState<boolean | null>(null);
  const [telCharla, setTelCharla] = useState<string | null>(null);
  const [configInicial, setConfigInicial] = useState<'servicios' | 'cobros' | 'equipo'>('servicios');
  const gestor = GESTORES.includes(usuario.role);
  const dueno = ['owner', 'dueño', 'director'].includes(usuario.role);

  const cargar = useCallback(async () => {
    try {
      const r = await agenda.resumen();
      setRes(r);
      setError('');
      setEnAlta((prev) => (prev === null ? !r.alta.completa && r.gestor : prev));
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar tu agenda'));
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  useDiaAlDia(res, cargar);

  // Vuelta de Mercado Pago / Google (OAuth): ?agenda=mp_ok ...
  useEffect(() => {
    const pestania = leerVueltaOAuth();
    if (!pestania) return;
    setConfigInicial(pestania);
    setSeccion('configuracion');
    setEnAlta(false);
  }, []);

  const abrirCharla = useCallback((tel: string) => { setTelCharla(tel); setSeccion('mensajes'); }, []);
  const usarTel = useCallback(() => setTelCharla(null), []);

  const NAV: Array<{ k: Seccion; t: string; I: typeof CalendarDays; solo?: boolean }> = [
    { k: 'agenda', t: 'Agenda', I: CalendarDays },
    { k: 'clientes', t: 'Clientes', I: Users },
    { k: 'mensajes', t: 'Mensajes', I: MessageCircle },
    { k: 'recepcionista', t: 'Recepcionista', I: Bot },
    { k: 'metricas', t: 'Métricas', I: BarChart3 },
    { k: 'configuracion', t: 'Configuración', I: Settings, solo: true },
    { k: 'equipo', t: 'Accesos', I: Shield },
    { k: 'cuenta', t: 'Mi cuenta', I: CreditCard },
  ];
  const nav = NAV.filter((n) => !n.solo || gestor);
  const titulo = nav.find((n) => n.k === seccion)?.t || '';
  const ir = (k: Seccion) => { setSeccion(k); setMenu(false); setEnAlta(false); };

  const lateral = (
    <nav className="flex h-full flex-col gap-1 p-3" aria-label="Menú">
      <div className="mb-4 flex items-center gap-2 px-2 pt-1">
        <LogoAtiendex size={34} />
        <div className="min-w-0">
          <div className="truncate font-bold leading-tight">{tenantNombre}</div>
          <div className="text-xs text-atx-suave">Atiendex, de Sando Call</div>
        </div>
      </div>
      {nav.map(({ k, t, I }) => (
        <button key={k} type="button" onClick={() => ir(k)} aria-current={seccion === k && !enAlta ? 'page' : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left font-medium ${seccion === k && !enAlta ? 'bg-atx-rojo text-white' : 'text-atx-suave hover:bg-atx-panel2 hover:text-atx-texto'}`}>
          <I size={19} aria-hidden="true" /> {t}
        </button>
      ))}
      {gestor && res && !res.alta.completa && !enAlta && (
        <button type="button" onClick={() => { setEnAlta(true); setMenu(false); }} className="mt-2 rounded-xl border border-atx-rojo/60 px-3 py-2 text-left text-sm text-atx-rojo-claro hover:bg-atx-rojo/10">Terminar el alta →</button>
      )}
      <div className="mt-auto space-y-2 border-t border-atx-borde pt-3">
        <div className="px-2 text-xs text-atx-suave"><div className="truncate font-medium text-atx-texto">{usuario.name}</div><div className="truncate">{usuario.email}</div></div>
        <button type="button" onClick={onSalir} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-atx-suave hover:bg-atx-panel2 hover:text-atx-texto"><LogOut size={18} /> Salir</button>
      </div>
    </nav>
  );

  return (
    <div className="atx min-h-screen md:flex" data-tenant={tenantSlug}>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-atx-borde bg-atx-panel px-3 py-2 md:hidden">
        <button type="button" onClick={() => setMenu(true)} className="rounded-lg p-2" aria-label="Abrir menú"><Menu size={22} /></button>
        <LogoAtiendex size={28} />
        <span className="min-w-0 flex-1 truncate font-semibold">{enAlta ? 'Alta' : titulo}</span>
      </header>
      {menu && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setMenu(false)} aria-hidden="true" />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto border-r border-atx-borde bg-atx-panel transition-transform md:static md:z-auto md:min-h-screen md:w-60 md:shrink-0 md:translate-x-0 ${menu ? 'translate-x-0' : '-translate-x-full'}`}>
        <button type="button" onClick={() => setMenu(false)} className="absolute right-2 top-2 rounded-lg p-2 text-atx-suave md:hidden" aria-label="Cerrar menú"><X size={20} /></button>
        {lateral}
      </aside>
      <main className="min-w-0 flex-1 p-3 sm:p-5 lg:p-6">
        <BannerCobranza onPagar={dueno ? () => ir('cuenta') : undefined} exportar={gestor ? { url: '/agenda/exportar', archivo: 'mi-agenda.xlsx' } : null} />
        {error && !res && (
          <Tarjeta><p className="mb-3">{error}</p><Boton onClick={cargar}>Reintentar</Boton></Tarjeta>
        )}
        {!res && !error && <Cargando texto="Cargando tu agenda…" />}
        {res && (enAlta ? (
          <AltaAsistente res={res} onCambio={cargar} onTerminar={() => { setEnAlta(false); setSeccion('agenda'); }} />
        ) : (
          <>
            {seccion !== 'agenda' && <h1 className="mb-4 hidden text-2xl font-extrabold md:block">{titulo}</h1>}
            {seccion === 'agenda' && <Agenda res={res} onAbrirCharla={abrirCharla} />}
            {seccion === 'clientes' && <Clientes res={res} onAbrirCharla={abrirCharla} />}
            {seccion === 'mensajes' && <Mensajes telInicial={telCharla} onTelUsado={usarTel} />}
            {seccion === 'recepcionista' && <Recepcionista key={JSON.stringify(res.ajustes.bot)} res={res} onCambio={cargar} />}
            {seccion === 'metricas' && <Metricas res={res} />}
            {seccion === 'configuracion' && <Configuracion res={res} onCambio={cargar} inicial={configInicial} />}
            {seccion === 'equipo' && <Usuarios yo={usuario} />}
            {seccion === 'cuenta' && (
              <div className="space-y-4">
                {dueno ? <div className="atx-hoja p-4"><MiCuentaFacturacion /></div> : <Tarjeta><p className="text-sm text-atx-suave">La facturación la ve el dueño de la cuenta.</p></Tarjeta>}
                <Tarjeta titulo="Mi contraseña"><div className="atx-hoja p-4"><CambiarClave onListo={(tk) => { localStorage.setItem('token', tk); api.defaults.headers.common.Authorization = `Bearer ${tk}`; avisar('Contraseña cambiada', 'ok'); }} /></div></Tarjeta>
              </div>
            )}
          </>
        ))}
      </main>
    </div>
  );
}
