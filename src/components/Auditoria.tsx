/**
 * Auditoría del CRM (permiso auditoria.ver): quién cambió qué en usuarios, roles y permisos,
 * configuración y WhatsApp. Lo más nuevo primero, de a 100 (GET /api/auditoria).
 */
import { useCallback, useEffect, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { api } from '../api';
import { mensajeDeError } from '../ui/avisos';

type Evento = {
  id: number;
  actor_tipo: string;
  actor_email: string | null;
  accion: string;
  detalle: Record<string, unknown> | string | null;
  created_at: string;
};

const ACCIONES: Record<string, string> = {
  rol_crear: 'Creó un rol',
  rol_editar: 'Editó un rol',
  rol_orden: 'Cambió el orden de los roles',
  rol_activar: 'Activó un rol',
  rol_desactivar: 'Desactivó un rol',
  rol_eliminar: 'Eliminó un rol',
  usuario_crear: 'Creó un usuario',
  usuario_editar: 'Editó un usuario',
  usuario_baja: 'Dio de baja un usuario',
  usuario_bloquear: 'Bloqueó un usuario',
  usuario_desbloquear: 'Desbloqueó un usuario',
  usuario_clave: 'Cambió una contraseña',
};

const FILTROS = [
  { v: '', label: 'Todo' },
  { v: 'rol_', label: 'Roles y permisos' },
  { v: 'usuario', label: 'Usuarios' },
  { v: 'config', label: 'Configuración' },
  { v: 'whatsapp', label: 'WhatsApp' },
];

const fecha = (s: string) => new Date(s).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Resumen legible del detalle (sin volcar JSON crudo). */
function resumen(d: Evento['detalle']): string {
  if (!d) return '';
  if (typeof d === 'string') return d;
  const partes: string[] = [];
  const v = (k: string) => d[k];
  if (v('nombre')) partes.push(String(v('nombre')));
  if (v('rol_antes') || v('rol_despues')) partes.push(`rol: ${v('rol_antes') ?? '—'} → ${v('rol_despues') ?? '—'}`);
  if (v('antes') && typeof v('antes') === 'object' && (v('antes') as Record<string, unknown>).nombre && v('despues') && typeof v('despues') === 'object') {
    const a = v('antes') as Record<string, unknown>;
    const b = v('despues') as Record<string, unknown>;
    if (a.nombre !== b.nombre) partes.push(`nombre: ${a.nombre} → ${b.nombre}`);
    if (a.alcance !== b.alcance) partes.push(`ve: ${a.alcance} → ${b.alcance}`);
    if (a.recibe_leads !== b.recibe_leads) partes.push(b.recibe_leads ? 'ahora recibe leads' : 'ya no recibe leads');
    if (JSON.stringify(a.permisos) !== JSON.stringify(b.permisos)) partes.push('cambió permisos');
  }
  if (v('usuarios_movidos')) partes.push(`${v('usuarios_movidos')} usuarios movidos`);
  if (v('email')) partes.push(String(v('email')));
  if (v('campos') && Array.isArray(v('campos'))) partes.push(`campos: ${(v('campos') as string[]).join(', ')}`);
  return partes.join(' · ');
}

export default function Auditoria() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [filtro, setFiltro] = useState('');
  const [texto, setTexto] = useState('');
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async (antes?: number) => {
    setCargando(true);
    try {
      const r = await api.get('/auditoria', { params: { accion: filtro || undefined, antes_de: antes } });
      const nuevos: Evento[] = r.data.eventos || [];
      setEventos((prev) => (antes && prev ? [...prev, ...nuevos] : nuevos));
      setHayMas(nuevos.length === 100);
      setError('');
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo leer la auditoría.'));
    } finally {
      setCargando(false);
    }
  }, [filtro]);
  useEffect(() => { cargar(); }, [cargar]);

  const q = texto.trim().toLowerCase();
  const visibles = (eventos || []).filter((e) => !q || `${e.actor_email || ''} ${ACCIONES[e.accion] || e.accion} ${resumen(e.detalle)}`.toLowerCase().includes(q));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-bold text-gray-800 sm:text-3xl"><ScrollText className="h-7 w-7" /> Auditoría</h2>
        <p className="mt-1 text-sm text-gray-600">Quién cambió usuarios, roles, permisos y configuración de la cuenta.</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1">
          {FILTROS.map((f) => (
            <button key={f.v} onClick={() => setFiltro(f.v)} className={`rounded-md px-3 py-1.5 text-sm font-medium ${filtro === f.v ? 'bg-white text-blue-700 shadow' : 'text-gray-600 hover:text-gray-900'}`}>{f.label}</button>
          ))}
        </div>
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por persona o cambio" aria-label="Buscar en la auditoría" className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm" />
        </label>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>}
      {!eventos && !error && <p className="rounded-xl bg-white p-6 text-gray-500 shadow" role="status">Cargando…</p>}
      {eventos && (
        <div className="overflow-hidden rounded-xl bg-white shadow">
          {visibles.length === 0 ? (
            <p className="p-6 text-center text-gray-500">Todavía no hay cambios registrados{filtro || q ? ' con ese filtro' : ''}.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {visibles.map((e) => (
                <li key={e.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="w-32 shrink-0 text-xs text-gray-500">{fecha(e.created_at)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-gray-900">
                      <span className="font-medium">{e.actor_email || (e.actor_tipo === 'usuario' ? 'Un usuario' : 'Equipo de Alluma CRM')}</span>
                      {' '}{(ACCIONES[e.accion] || e.accion.replace(/_/g, ' ')).toLowerCase()}
                    </p>
                    {resumen(e.detalle) && <p className="break-words text-xs text-gray-600">{resumen(e.detalle)}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {hayMas && (
            <div className="border-t p-3 text-center">
              <button onClick={() => cargar(eventos[eventos.length - 1]?.id)} disabled={cargando} className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">{cargando ? 'Cargando…' : 'Ver más'}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
