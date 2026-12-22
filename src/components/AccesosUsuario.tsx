/**
 * Accesos de un usuario: link para elegir contraseña (Copiar / Mandar por WhatsApp), obligar a cambiarla,
 * bloquear / desbloquear, cerrar sesiones y teléfono. Lo usan el panel de Alluma CRM (Tenants → cuenta →
 * Usuarios) y el dueño desde su CRM (Usuarios → Editar), cada uno con su API (`llamar`).
 *
 * Las contraseñas no se ven nunca: se manda un link de un solo uso (vence en 24 h). Cada link nuevo anula el anterior.
 */
import { useState, type ReactNode } from 'react';
import { LinkCopiable } from './LinkCopiable';
import Dialogo from '../ui/Dialogo';
import { telefonoLindo } from './accesosFormato';

export type UsuarioAcceso = {
  id: number; name: string; email: string; role: string; active: boolean | number;
  bloqueado?: boolean; debe_cambiar_clave?: boolean; telefono?: string | null; ultimo_ingreso?: string | null;
};

/** POST/PUT a la ruta del usuario (ej. '/link'); devuelve el JSON de la respuesta o tira el error del backend. */
export type Llamar = (sufijo: string, body?: Record<string, unknown>, metodo?: 'post' | 'put') => Promise<Record<string, unknown>>;

const errorDe = (e: unknown, def = 'No se pudo completar') =>
  (e as { response?: { data?: { error?: string } } })?.response?.data?.error || (e as Error)?.message || def;


/** Etiquetas de estado de acceso (para la lista). */
export function EstadoAcceso({ u }: { u: UsuarioAcceso }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {!u.active && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">Inactivo</span>}
      {!!u.bloqueado && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Bloqueado</span>}
      {!!u.debe_cambiar_clave && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Cambia la clave al entrar</span>}
    </span>
  );
}

type Props = {
  u: UsuarioAcceso;
  llamar: Llamar;
  /** Se llama con el usuario actualizado (o sin nada para recargar). */
  onCambio: (u?: UsuarioAcceso) => void;
  /** Es el usuario que está usando el CRM: no se bloquea ni se fuerza a sí mismo. */
  propio?: boolean;
  /** Mensajes (toast) de quien lo usa. */
  avisar: (msg: string, tipo?: 'ok' | 'error') => void;
  compacto?: boolean;
};

export default function AccesosUsuario({ u, llamar, onCambio, propio = false, avisar, compacto = false }: Props) {
  const [ocupado, setOcupado] = useState('');
  const [dialogo, setDialogo] = useState<null | 'link' | 'telefono' | 'bloquear' | 'cerrar'>(null);
  const activo = !!u.active;

  const accion = async (clave: string, sufijo: string, body: Record<string, unknown> | undefined, ok: string, metodo: 'post' | 'put' = 'post') => {
    setOcupado(clave);
    try {
      const r = await llamar(sufijo, body, metodo);
      avisar(ok, 'ok');
      onCambio((r.usuario as UsuarioAcceso) || undefined);
      return r;
    } catch (e) {
      avisar(errorDe(e), 'error');
      return null;
    } finally {
      setOcupado('');
    }
  };

  const boton = `rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${compacto ? '' : 'sm:text-sm'}`;
  const normal = `${boton} border-gray-300 bg-white text-gray-800 hover:bg-gray-50`;
  const peligro = `${boton} border-red-200 bg-white text-red-700 hover:bg-red-50`;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {!propio && (
          <button type="button" className={normal} disabled={!activo || !!u.bloqueado || !!ocupado} onClick={() => setDialogo('link')}
            title={!activo ? 'Está dado de baja' : u.bloqueado ? 'Está bloqueado' : 'Link de un solo uso para que elija su contraseña'}>
            Link de contraseña
          </button>
        )}
        {!propio && (
          <button type="button" className={normal} disabled={!activo || !!ocupado}
            onClick={() => accion('forzar', '/forzar-cambio', { activo: !u.debe_cambiar_clave },
              u.debe_cambiar_clave ? 'Ya no tiene que cambiar la contraseña' : 'Va a tener que elegir otra contraseña al entrar')}>
            {u.debe_cambiar_clave ? 'Quitar cambio obligatorio' : 'Obligar a cambiar la clave'}
          </button>
        )}
        {!propio && (u.bloqueado
          ? <button type="button" className={normal} disabled={!!ocupado} onClick={() => accion('bloquear', '/bloquear', { activo: false }, `${u.name || u.email} puede volver a entrar`)}>Desbloquear</button>
          : <button type="button" className={peligro} disabled={!activo || !!ocupado} onClick={() => setDialogo('bloquear')}>Bloquear</button>)}
        <button type="button" className={normal} disabled={!!ocupado} onClick={() => setDialogo('cerrar')}>Cerrar sesiones</button>
        <button type="button" className={normal} disabled={!!ocupado} onClick={() => setDialogo('telefono')}>
          {u.telefono ? `Teléfono ${telefonoLindo(u.telefono)}` : 'Cargar teléfono'}
        </button>
      </div>

      {dialogo === 'link' && <DialogoLink u={u} llamar={llamar} cerrar={() => setDialogo(null)} onCambio={onCambio} />}
      {dialogo === 'telefono' && (
        <DialogoTelefono u={u} cerrar={() => setDialogo(null)}
          guardar={async (tel) => { const r = await accion('telefono', '/telefono', { telefono: tel }, tel ? 'Teléfono guardado' : 'Teléfono borrado', 'put'); if (r) setDialogo(null); }} />
      )}
      {dialogo === 'bloquear' && (
        <DialogoConfirmar titulo={`Bloquear a ${u.name || u.email}`} texto="No va a poder entrar hasta que lo desbloquees. Se cierran sus sesiones abiertas en el momento y los links que tenga pendientes dejan de servir. Sus datos y sus leads no se tocan."
          confirmar="Bloquear" peligro cerrar={() => setDialogo(null)}
          ok={async () => { setDialogo(null); await accion('bloquear', '/bloquear', { activo: true }, `${u.name || u.email} quedó bloqueado`); }} />
      )}
      {dialogo === 'cerrar' && (
        <DialogoConfirmar titulo={propio ? 'Cerrar todas mis sesiones' : `Cerrar las sesiones de ${u.name || u.email}`}
          texto={propio ? 'Se cierran todas tus sesiones, también esta: vas a tener que volver a entrar.' : 'Se cierra en todos los dispositivos donde esté abierto el CRM. Puede volver a entrar con su contraseña.'}
          confirmar="Cerrar sesiones" cerrar={() => setDialogo(null)}
          ok={async () => { setDialogo(null); await accion('cerrar', '/cerrar-sesiones', undefined, 'Sesiones cerradas'); }} />
      )}
    </div>
  );
}

function Marco({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={cerrar}>
      <Dialogo onClose={cerrar} etiqueta={titulo} className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl bg-white p-5 shadow-xl space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-gray-900">{titulo}</h2>
        {children}
      </Dialogo>
    </div>
  );
}

function DialogoConfirmar({ titulo, texto, confirmar, peligro, ok, cerrar }: { titulo: string; texto: string; confirmar: string; peligro?: boolean; ok: () => void; cerrar: () => void }) {
  return (
    <Marco titulo={titulo} cerrar={cerrar}>
      <p className="text-sm text-gray-600">{texto}</p>
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        <button type="button" onClick={cerrar} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Cancelar</button>
        <button type="button" onClick={ok} className={`px-4 py-2 text-sm rounded-lg text-white ${peligro ? 'bg-red-600 hover:bg-red-700' : 'bg-gray-900 hover:bg-gray-700'}`}>{confirmar}</button>
      </div>
    </Marco>
  );
}

function DialogoTelefono({ u, guardar, cerrar }: { u: UsuarioAcceso; guardar: (tel: string) => void; cerrar: () => void }) {
  const [tel, setTel] = useState(u.telefono ? `+${u.telefono}` : '');
  return (
    <Marco titulo={`Teléfono de ${u.name || u.email}`} cerrar={cerrar}>
      <p className="text-sm text-gray-600">Celular con WhatsApp, con código de área (ej. 11 2345 6789). Se usa para mandarle links para elegir contraseña y para "Olvidé mi contraseña".</p>
      <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="11 2345 6789" autoFocus
        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-400" />
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        <button type="button" onClick={cerrar} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Cancelar</button>
        {u.telefono && <button type="button" onClick={() => guardar('')} className="px-4 py-2 text-sm rounded-lg border border-red-200 text-red-700 hover:bg-red-50">Borrar</button>}
        <button type="button" onClick={() => guardar(tel)} disabled={!tel.trim()} className="px-4 py-2 text-sm rounded-lg bg-gray-900 text-white hover:bg-gray-700 disabled:opacity-50">Guardar</button>
      </div>
    </Marco>
  );
}

/** Link para elegir contraseña: copiarlo o mandarlo por WhatsApp desde el número de la plataforma. */
function DialogoLink({ u, llamar, cerrar, onCambio }: { u: UsuarioAcceso; llamar: Llamar; cerrar: () => void; onCambio: (u?: UsuarioAcceso) => void }) {
  const [link, setLink] = useState('');
  const [tel, setTel] = useState(u.telefono ? `+${u.telefono}` : '');
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const generar = async () => {
    setOcupado(true);
    setEstado(null);
    try {
      const r = await llamar('/link');
      setLink(String(r.link));
    } catch (e) {
      setEstado({ tipo: 'error', texto: errorDe(e) });
    } finally {
      setOcupado(false);
    }
  };

  const mandar = async () => {
    setOcupado(true);
    setEstado(null);
    try {
      const r = await llamar('/link/whatsapp', { telefono: tel.trim() || undefined });
      if (r.enviado) {
        setLink('');
        setEstado({ tipo: 'ok', texto: r.simulado ? `Teléfono de prueba: no se mandó nada (simulado).` : `Listo: le llegó por WhatsApp al +${r.telefono} desde el número de la plataforma.` });
        onCambio();
      } else {
        // No salió: el link igual se generó, para copiarlo y mandarlo a mano
        setLink(String(r.link || ''));
        setEstado({ tipo: 'error', texto: String(r.error || 'El WhatsApp no salió') });
      }
    } catch (e) {
      setEstado({ tipo: 'error', texto: errorDe(e) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Marco titulo={`Link de contraseña para ${u.name || u.email}`} cerrar={cerrar}>
      <p className="text-sm text-gray-600">
        Con el link elige una contraseña nueva. Sirve <b>una sola vez</b> y vence en <b>24 horas</b>. Cada link nuevo anula el anterior.
        Nadie ve la contraseña: ni vos ni el administrador de Alluma CRM.
      </p>
      <div className="rounded-lg border border-gray-200 p-3 space-y-2">
        <p className="text-sm font-medium text-gray-800">Mandar por WhatsApp</p>
        <div className="flex gap-2">
          <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="Celular (ej. 11 2345 6789)"
            className="flex-1 min-w-0 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-400" />
          <button type="button" onClick={mandar} disabled={ocupado || !tel.trim()}
            className="shrink-0 px-3 py-2 text-sm font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50">
            {ocupado ? 'Mandando…' : 'Mandar por WhatsApp'}
          </button>
        </div>
        <p className="text-xs text-gray-500">Sale desde el número de la plataforma.{u.telefono ? '' : ' Si querés que quede guardado, cargalo con "Cargar teléfono".'}</p>
      </div>
      <div className="rounded-lg border border-gray-200 p-3 space-y-2">
        <p className="text-sm font-medium text-gray-800">Copiar el link</p>
        {link
          ? <LinkCopiable link={link} ayuda="Pasáselo por donde quieras. Sirve una sola vez." />
          : <button type="button" onClick={generar} disabled={ocupado} className="px-3 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50">Generar link para copiar</button>}
      </div>
      {estado && <p className={`text-sm ${estado.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{estado.texto}</p>}
      <div className="flex justify-end">
        <button type="button" onClick={cerrar} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Listo</button>
      </div>
    </Marco>
  );
}
