/**
 * Accesos de la cuenta Atiendex: quién entra a la app. Roles simples:
 *   Dueño/a (owner) · Encargado/a (gerente: configura la agenda) · Equipo (vendedor: agenda, clientes y mensajes).
 * Las contraseñas nunca se ven: se invita por email o se manda un link (ver AccesosUsuario).
 */
import { esOwner, nombreRol, puede, soloPropios, veTodo, type ConRol } from '../permisos';

/** Roles fijos de la plataforma (ids, no nombres): encargado = gerente (3), equipo = vendedor (5). */
const IDS_ATX = { encargado: 3, equipo: 5 } as const;
import { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api } from '../api';
import { listUsers, createUser, updateUser, type User } from '../services/users';
import AccesosUsuario, { EstadoAcceso, type UsuarioAcceso } from '../components/AccesosUsuario';
import { LinkCopiable } from '../components/LinkCopiable';
import { Boton, Campo, Cargando, Modal, Tarjeta } from './ui';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';


type Yo = ConRol & { id: number };

export default function Usuarios({ yo }: { yo: Yo }) {
  const [lista, setLista] = useState<User[] | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState<User | null>(null);
  const gestor = puede(yo, 'usuarios', 'ver') && !soloPropios(yo);
  /** Las mismas reglas que el backend (routes/users.js): un encargado solo maneja al equipo que invitó. */
  const puedeEditar = (u: User) => {
    if (u.id === yo.id || esOwner(u) || !puede(yo, 'usuarios', 'editar')) return false;
    if (veTodo(yo)) return true;
    if (!soloPropios(yo)) return Number(u.reportsTo) === Number(yo.id);
    return false;
  };
  const cargar = useCallback(async () => { try { setLista(await listUsers()); } catch (e) { avisar(mensajeDeError(e), 'error'); } }, []);
  useEffect(() => { cargar(); }, [cargar]);

  return (
    <Tarjeta titulo="Equipo con acceso a la app" accion={gestor && <Boton chico onClick={() => setNuevo(true)}><UserPlus size={16} /> Invitar</Boton>}>
      <p className="mb-3 text-sm text-atx-suave">Encargado/a: ve todo y cambia la configuración. Equipo: ve la agenda, carga turnos y contesta mensajes. Las contraseñas no las ve nadie; si alguien no puede entrar, mandale un link nuevo.</p>
      {!lista ? <Cargando /> : (
        <ul className="divide-y divide-atx-borde">
          {lista.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="min-w-0">
                <span className="block font-semibold">{u.name}{u.id === yo.id ? ' (vos)' : ''}</span>
                <span className="block truncate text-xs text-atx-suave">{u.email || '—'} · {nombreRol(u)}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="atx-hoja rounded-full px-1"><EstadoAcceso u={u as UsuarioAcceso} /></span>
                {puedeEditar(u) && <Boton variante="secundario" chico onClick={() => setEditando(u)}>Accesos</Boton>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {nuevo && <Invitar yo={yo} onClose={() => setNuevo(false)} onListo={() => { cargar(); }} />}
      {editando && (
        <Modal titulo={`Accesos: ${editando.name}`} onClose={() => setEditando(null)} ancho="max-w-xl"
          pie={<>
            {!!editando.active && editando.id !== yo.id && (
              <Boton variante="peligro" onClick={async () => {
                if (!(await confirmar({ titulo: `¿Quitarle el acceso a ${editando.name}?`, texto: 'No va a poder entrar más. Los turnos y mensajes quedan.', peligro: true, confirmarTexto: 'Quitar acceso' }))) return;
                try { await updateUser(editando.id, { active: false }); avisar('Acceso quitado', 'ok'); setEditando(null); cargar(); } catch (e) { avisar(mensajeDeError(e), 'error'); }
              }}>Quitar acceso</Boton>
            )}
            {!editando.active && <Boton onClick={async () => { try { await updateUser(editando.id, { active: true }); avisar('Acceso devuelto', 'ok'); setEditando(null); cargar(); } catch (e) { avisar(mensajeDeError(e), 'error'); } }}>Devolverle el acceso</Boton>}
            <Boton variante="secundario" onClick={() => setEditando(null)}>Cerrar</Boton>
          </>}>
          <div className="atx-hoja p-3">
            <AccesosUsuario u={editando as UsuarioAcceso} propio={editando.id === yo.id}
              llamar={async (sufijo, body, metodo = 'post') => (await api[metodo](`/users/${editando.id}${sufijo}`, body || {})).data}
              avisar={(m, tipo) => avisar(m, tipo === 'error' ? 'error' : 'ok')}
              onCambio={() => { listUsers().then((uu) => { setLista(uu); const f = uu.find((x) => x.id === editando.id); if (f) setEditando(f); }).catch(() => {}); }} compacto />
          </div>
        </Modal>
      )}
    </Tarjeta>
  );
}

function Invitar({ yo, onClose, onListo }: { yo: Yo; onClose: () => void; onListo: () => void }) {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<'gerente' | 'vendedor'>('vendedor');
  const [link, setLink] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const puedeEncargado = veTodo(yo);
  const guardar = async () => {
    setEnviando(true);
    try {
      const u = await createUser({ name: nombre.trim(), email: email.trim(), role_id: puedeEncargado && rol === 'gerente' ? IDS_ATX.encargado : IDS_ATX.equipo, reportsTo: yo.id });
      onListo();
      if (u.invitacion?.enviada) { avisar(`Le mandamos la invitación a ${email.trim()}`, 'ok'); onClose(); } else if (u.invitacion?.link) setLink(u.invitacion.link);
      else onClose();
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setEnviando(false); }
  };
  return (
    <Modal titulo="Invitar al equipo" onClose={onClose}
      pie={link ? <Boton onClick={onClose}>Listo</Boton> : <><Boton variante="secundario" onClick={onClose}>Cancelar</Boton><Boton onClick={guardar} disabled={enviando || !nombre.trim() || !email.trim()}>Invitar</Boton></>}>
      {link ? (
        <div className="atx-hoja p-3"><LinkCopiable link={link} ayuda="El email no salió: mandale este link para que elija su contraseña (sirve una vez, vence en 24 h)." /></div>
      ) : (
        <div className="space-y-3">
          <Campo etiqueta="Nombre" htmlFor="inv-n"><input id="inv-n" className="atx-campo" value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
          <Campo etiqueta="Email" htmlFor="inv-e" ayuda="Le llega un link para elegir su contraseña."><input id="inv-e" type="email" className="atx-campo" value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
          {puedeEncargado && (
            <Campo etiqueta="Rol" htmlFor="inv-r">
              <select id="inv-r" className="atx-campo" value={rol} onChange={(e) => setRol(e.target.value as 'gerente' | 'vendedor')}>
                <option value="vendedor">Equipo (agenda, clientes y mensajes)</option>
                <option value="gerente">Encargado/a (también configura)</option>
              </select>
            </Campo>
          )}
        </div>
      )}
    </Modal>
  );
}
