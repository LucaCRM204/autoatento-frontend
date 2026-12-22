/**
 * Tenants → cuenta → Usuarios: todos los usuarios del CRM con rol, estado y último ingreso.
 * Por usuario: link para elegir contraseña (Copiar / Mandar por WhatsApp desde el número de la plataforma),
 * obligar a cambiarla, bloquear / desbloquear, cerrar sesiones y teléfono. Todo queda en Auditoría.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe, type Tenant } from './api';
import { Card, Aviso } from './ui';
import { toast } from './formato';
import AccesosUsuario, { EstadoAcceso, type UsuarioAcceso, type Llamar } from '../components/AccesosUsuario';
import { fechaHora } from '../components/accesosFormato';

const ROL: Record<string, string> = { owner: 'Dueño', dueño: 'Dueño', director: 'Admin', gerente: 'Gerente', supervisor: 'Supervisor', vendedor: 'Vendedor' };

export default function TenantUsuarios({ t }: { t: Tenant }) {
  const [usuarios, setUsuarios] = useState<UsuarioAcceso[] | null>(null);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState('');

  const cargar = useCallback(() => {
    sa.get(`/tenants/${t.id}/usuarios`).then((r) => { setUsuarios(r.data.usuarios); setError(''); }).catch((e) => setError(errorDe(e)));
  }, [t.id]);
  useEffect(cargar, [cargar]);

  const llamarDe = (u: UsuarioAcceso): Llamar => async (sufijo, body, metodo = 'post') =>
    (await sa[metodo](`/tenants/${t.id}/usuarios/${u.id}${sufijo}`, body || {})).data;

  const actualizar = (u?: UsuarioAcceso) => {
    if (!u) return cargar();
    setUsuarios((l) => l && l.map((x) => (x.id === u.id ? { ...x, ...u } : x)));
  };

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!usuarios) return <p className="text-sm text-slate-500">Cargando…</p>;
  const q = filtro.trim().toLowerCase();
  const lista = q ? usuarios.filter((u) => `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q)) : usuarios;

  return (
    <div className="space-y-4">
      <Aviso>
        Las contraseñas no se ven nunca (se guardan cifradas). Si alguien no puede entrar, mandale un <b>link de contraseña</b>: sirve una vez y vence en 24 horas.
        Cada acción queda en Auditoría con quién la hizo y a qué usuario.
      </Aviso>
      {t.estado !== 'activo' && <Aviso tipo="error">La cuenta está {t.estado}: los usuarios no pueden entrar igual.</Aviso>}
      <Card titulo={`Usuarios (${usuarios.length})`} accion={
        <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar" className="w-36 sm:w-56 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
      }>
        {!lista.length && <p className="text-sm text-slate-500">{usuarios.length ? 'Ningún usuario coincide.' : 'Todavía no hay usuarios. Usá "Invitar usuario" en Resumen.'}</p>}
        <ul className="divide-y divide-slate-100">
          {lista.map((u) => (
            <li key={u.id} className="py-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 break-all">{u.name || u.email} <span className="font-normal text-slate-500">· {ROL[u.role] || u.role}</span></p>
                  <p className="text-xs text-slate-500 break-all">{u.email}</p>
                </div>
                <div className="text-right">
                  <EstadoAcceso u={u} />
                  <p className="text-xs text-slate-500 mt-0.5">Último ingreso: {fechaHora(u.ultimo_ingreso)}</p>
                </div>
              </div>
              {t.estado === 'activo' && <AccesosUsuario u={u} llamar={llamarDe(u)} onCambio={actualizar} avisar={(m, tipo) => toast(m, tipo === 'error' ? 'error' : 'ok')} compacto />}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
