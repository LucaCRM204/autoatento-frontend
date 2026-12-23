/**
 * Panel → Pase de equipos: de los CRMs viejos a los nuevos.
 * Se carga a mano (equipo por equipo) o con el Excel completo; nada pasa hasta escribir el nombre
 * del CRM de destino. El CRM viejo solo se lee. Usa /api/superadmin/pase.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sa, errorDe } from './api';
import { Aviso, Button, Card, Confirmar, Field, Input, Select } from './ui';
import { fecha, toast } from './formato';

interface Persona { id: number; name: string; login: string; rol: string; rol_id: number; jefe_id: number | null; leads: number; vendidos: number }
interface Equipo { cabeza_id: number; tipo: string; nombre: string; rol: string; gerente: string; supervisor: string; jefe_id: number | null; jefe: string | null; usuarios: Persona[]; leads: number; marcas: Record<string, number>; inactivos: { id: number; name: string; leads: number }[] }
interface Origen { clave: string; nombre: string; conectado: boolean }
interface Destino { slug: string; nombre: string; marcas: string[]; usuarios: { id: number; name: string; email: string; rol: string }[]; roles?: { id: number; nombre: string }[]; error: string | null }
interface Depende { tipo: 'dueno' | 'destino' | 'origen'; id?: number; origen?: string; nombre?: string }
interface Opciones { desde: string; estados: string[] | null; dudosas: boolean; inactivos: 'no' | 'supervisor' | 'repartir'; repetidos: 'pasar' | 'saltear'; bloqueados: boolean; repartir_en?: 'equipo' | 'crm'; roles: Record<string, number> }
interface Kn { k: string; n: number }
interface Vista {
  usuarios: { id: number; nombre: string; nombre_viejo: string | null; login: string; rol: string; jefe: string | null; leads: number; en_destino: 'nuevo' | 'se_unifica' | 'ya_paso'; unifica_con: string | null }[];
  depende_de: { nombre: string; pendiente: boolean };
  leads: { total: number; vendidos?: number; nuevos: number; ya_pasados: number; por_estado: Kn[]; por_marca: Kn[]; marca_deducida: number };
  no_pasan: { marca: Rechazo; dudosos: Rechazo };
  sin_vendedor_activo: { n: number; pasan: boolean; como?: Opciones['inactivos']; sin_equipo?: number; vendidos?: number; reparto?: { vendedor: string; n: number }[]; detalle: { vendedor: string; n: number }[] };
  telefonos_repetidos: { n: number; pasan: boolean };
  problemas: string[]; avisos: string[];
}
interface Rechazo { n: number; detalle: { vendedor: string; marca: string; n: number }[] }
interface Resultado {
  usuarios?: { creados: number; unificados: number; ya_estaban: number };
  leads?: { creados: number; actualizados: number; sin_cambios: number; cambiados_en_nuevo: number; borrados_en_nuevo: number };
  totales?: { que: string; origen: number; destino: number; ok: boolean }[]; error?: string;
}
interface Pase {
  id: number; origen: string; cabeza_id: number; nombre: string; destino_slug: string; depende_de: Depende; usuarios: number[]; nombres: Record<string, string>;
  opciones: Opciones; nota: string | null; estado: 'borrador' | 'corriendo' | 'pasado' | 'error' | 'deshecho'; progreso: string | null; vista: Vista | null; vista_at: string | null; resultado: Resultado | null; pasado_at: string | null;
}
interface Base { origenes: Origen[]; destinos: Destino[]; desde: string; cerrados: string[]; en_trabajo: string[] }
type Accion = { tipo: 'pasar' | 'deshacer' | 'sacar'; pase: Pase } | { tipo: 'forzar'; pase: Pase; cambios: number } | { tipo: 'crm'; slug: string };

const num = (n: number) => n.toLocaleString('es-AR');
const s = (n: number, uno: string, varios: string) => `${num(n)} ${n === 1 ? uno : varios}`;
const ESTADO: Record<Pase['estado'], [string, string]> = {
  borrador: ['Sin pasar', 'bg-slate-100 text-slate-700'], corriendo: ['Pasando…', 'bg-sky-100 text-sky-800'], pasado: ['Pasado', 'bg-emerald-100 text-emerald-800'],
  error: ['Con error', 'bg-red-100 text-red-800'], deshecho: ['Deshecho', 'bg-amber-100 text-amber-800'],
};
const lindo = (e: string) => e.replace(/_/g, ' ');
const marca = (m: string) => (m === 'vw' ? 'Volkswagen' : m === 'motos' ? 'motos' : m.charAt(0).toUpperCase() + m.slice(1));

export default function PaseEquipos() {
  const [base, setBase] = useState<Base | null>(null);
  const [pases, setPases] = useState<Pase[]>([]);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState<Pase | 'nuevo' | null>(null);
  const [accion, setAccion] = useState<Accion | null>(null);
  const [ocupado, setOcupado] = useState('');
  const [excel, setExcel] = useState<{ texto: string; errores: { fila: number; equipo: string; motivo: string }[] } | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const recargar = useCallback(() => sa.get('/pase').then((r) => setPases(r.data.pases)), []);
  useEffect(() => {
    Promise.all([sa.get('/pase/origenes').then((r) => setBase(r.data)), recargar()]).catch((e) => setError(errorDe(e)));
  }, [recargar]);

  const corriendo = pases.some((p) => p.estado === 'corriendo');
  useEffect(() => {
    if (!corriendo) return;
    const t = setInterval(() => { recargar().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [corriendo, recargar]);

  const nombreCrm = (slug: string) => base?.destinos.find((d) => d.slug === slug)?.nombre || slug;
  const nombreOrigen = (c: string) => base?.origenes.find((o) => o.clave === c)?.nombre || c;
  const grupos = useMemo(() => {
    const m = new Map<string, Pase[]>();
    for (const p of pases) m.set(p.destino_slug, [...(m.get(p.destino_slug) || []), p]);
    return [...m];
  }, [pases]);

  const vistas = async (lista: Pase[]) => {
    try {
      for (const [i, p] of lista.entries()) {
        setOcupado(`Vista previa ${i + 1} de ${lista.length}: ${p.nombre}`);
        await sa.post(`/pase/${p.id}/vista`);
      }
    } catch (e) { toast(errorDe(e), 'error'); }
    setOcupado('');
    await recargar().catch(() => {});
  };

  const bajar = async () => {
    setOcupado('Armando el Excel');
    try {
      const r = await sa.get('/pase/excel', { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url; a.download = 'equipos-pase.xlsx'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch { toast('No se pudo armar el Excel', 'error'); }
    setOcupado('');
  };
  const subir = async (f?: File) => {
    if (!f) return;
    setOcupado('Leyendo el Excel'); setExcel(null);
    try {
      const fd = new FormData(); fd.append('archivo', f);
      const { data: d } = await sa.post('/pase/excel', fd);
      setExcel({
        texto: [s(d.creados, 'equipo cargado', 'equipos cargados'), d.actualizados && `${num(d.actualizados)} actualizados`, d.quitados && `${num(d.quitados)} sacados`, d.ya_pasados && `${num(d.ya_pasados)} que ya pasaron`,
          `${num(d.no_pasan)} no pasan`, d.sin_completar && `${num(d.sin_completar)} sin completar`].filter(Boolean).join(' · '),
        errores: d.errores,
      });
      await recargar();
    } catch (e) { toast(errorDe(e), 'error'); }
    setOcupado('');
    if (archivo.current) archivo.current.value = '';
  };

  const confirmar = async () => {
    const a = accion; if (!a) return;
    setAccion(null);
    try {
      if (a.tipo === 'crm') await sa.post(`/pase/destino/${a.slug}/ejecutar`, { confirmacion: a.slug });
      else if (a.tipo === 'pasar') await sa.post(`/pase/${a.pase.id}/ejecutar`, { confirmacion: a.pase.destino_slug });
      else if (a.tipo === 'sacar') await sa.delete(`/pase/${a.pase.id}`);
      else {
        await sa.post(`/pase/${a.pase.id}/deshacer`, { confirmacion: a.pase.destino_slug, forzar: a.tipo === 'forzar' });
        toast('Pase deshecho');
      }
    } catch (e) {
      const cambios = (e as { response?: { data?: { cambios?: number } } }).response?.data?.cambios;
      if (a.tipo === 'deshacer' && cambios) setAccion({ tipo: 'forzar', pase: a.pase, cambios });
      else toast(errorDe(e), 'error');
    }
    await recargar().catch(() => {});
    if (a.tipo === 'crm' || a.tipo === 'pasar') setTimeout(() => { recargar().catch(() => {}); }, 1200);
  };

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!base) return <p className="text-sm text-slate-600">Cargando…</p>;

  if (editando) {
    return <Editor base={base} pases={pases} pase={editando === 'nuevo' ? null : editando} onCerrar={() => setEditando(null)}
      onGuardado={async (p) => { setEditando(null); await recargar(); await vistas([p]); }} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Pase de equipos</h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">Elegí qué equipos pasan de los CRMs viejos a los nuevos. El CRM viejo solo se lee. Nada pasa hasta que lo confirmes escribiendo el nombre del CRM.</p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Button variante="secundario" onClick={bajar} disabled={!!ocupado}>Bajar Excel</Button>
          <Button variante="secundario" onClick={() => archivo.current?.click()} disabled={!!ocupado}>Subir Excel</Button>
          <input ref={archivo} type="file" accept=".xlsx" className="hidden" aria-label="Excel de equipos" onChange={(e) => subir(e.target.files?.[0])} />
          <Button onClick={() => setEditando('nuevo')}>Agregar equipo</Button>
        </div>
      </div>

      <p className="text-sm text-slate-600">
        CRMs viejos conectados: {base.origenes.filter((o) => o.conectado).map((o) => o.nombre).join(', ') || 'ninguno'}.
        {base.origenes.some((o) => !o.conectado) && <span className="text-amber-800"> Sin acceso todavía: {base.origenes.filter((o) => !o.conectado).map((o) => o.nombre).join(', ')}.</span>}
      </p>
      <div role="status" aria-live="polite">{ocupado && <Aviso>{ocupado}…</Aviso>}</div>
      {excel && (
        <Aviso tipo={excel.errores.length ? 'error' : 'ok'}>
          <p className="font-medium">{excel.texto}</p>
          {!!excel.errores.length && <ul className="mt-1 list-disc pl-5">{excel.errores.map((e, i) => <li key={i}>Fila {e.fila} ({e.equipo}): {e.motivo}</li>)}</ul>}
        </Aviso>
      )}

      {!grupos.length && <Card><p className="text-sm text-slate-600">Todavía no hay equipos cargados. Bajá el Excel, completá las tres columnas naranjas y subilo, o agregalos de a uno.</p></Card>}

      {grupos.map(([slug, lista]) => {
        const con = lista.filter((p) => p.vista);
        const usuarios = lista.reduce((a, p) => a + p.usuarios.length, 0);
        const leads = con.reduce((a, p) => a + (p.vista?.leads.total || 0), 0);
        return (
          <Card key={slug} titulo={nombreCrm(slug)} accion={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variante="secundario" className="!py-1.5" disabled={!!ocupado || corriendo} onClick={() => vistas(lista)}>Vista previa</Button>
              <Button className="!py-1.5" disabled={!!ocupado || corriendo} onClick={() => setAccion({ tipo: 'crm', slug })}>{lista.every((p) => p.estado === 'pasado') ? 'Repetir todo' : 'Pasar todo'}</Button>
            </div>}>
            <p className="text-sm text-slate-600 mb-3">{s(lista.length, 'equipo', 'equipos')} · {s(usuarios, 'usuario', 'usuarios')} · {con.length === lista.length ? s(leads, 'lead', 'leads') : 'falta la vista previa'}</p>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {ordenar(lista).map(({ p, nivel }) => (
                <Fila key={p.id} p={p} nivel={nivel} origen={nombreOrigen(p.origen)} bloqueado={!!ocupado || corriendo}
                  onVista={() => vistas([p])} onEditar={() => setEditando(p)} onAccion={(tipo) => setAccion({ tipo, pase: p })} />
              ))}
            </ul>
          </Card>
        );
      })}

      <Confirmar abierto={!!accion} onCancelar={() => setAccion(null)} onConfirmar={confirmar} peligro={!!accion && ['deshacer', 'forzar'].includes(accion.tipo)}
        titulo={!accion ? '' : accion.tipo === 'crm' ? `Pasar todo a ${nombreCrm(accion.slug)}` : accion.tipo === 'pasar' ? `Pasar ${accion.pase.nombre} a ${nombreCrm(accion.pase.destino_slug)}` : accion.tipo === 'sacar' ? `Sacar ${accion.pase.nombre} de la lista` : `Deshacer el pase de ${accion.pase.nombre}`}
        confirmarTexto={!accion ? '' : accion.tipo === 'sacar' ? 'Sacar' : accion.tipo === 'deshacer' ? 'Deshacer' : accion.tipo === 'forzar' ? 'Deshacer igual' : 'Pasar'}
        escribir={!accion || accion.tipo === 'sacar' ? undefined : accion.tipo === 'crm' ? accion.slug : accion.pase.destino_slug}
        texto={!accion ? '' : accion.tipo === 'crm' || accion.tipo === 'pasar' ? 'Los usuarios pasan con su clave de hoy; los marcados como bloqueados no entran hasta que los desbloquees. Si ya pasaron, se trae lo nuevo sin duplicar. El CRM viejo no cambia, y después se puede deshacer.'
          : accion.tipo === 'sacar' ? 'Sale de esta lista. No se borra nada de ningún CRM.'
            : accion.tipo === 'forzar' ? `${s(accion.cambios, 'lead de este pase ya se trabajó', 'leads de este pase ya se trabajaron')} en el CRM nuevo. Si deshacés, ese trabajo se pierde.`
              : 'Se borran del CRM nuevo los usuarios, leads y conversaciones que trajo este pase. En el CRM viejo sigue todo.'} />
    </div>
  );
}

/** Gerente → supervisor: cada equipo debajo de aquel del que depende. */
function ordenar(lista: Pase[]): { p: Pase; nivel: number }[] {
  const jefe = (p: Pase) => (p.depende_de.tipo === 'origen' ? lista.find((x) => x !== p && x.origen === (p.depende_de.origen || p.origen) && x.usuarios.includes(Number(p.depende_de.id))) : undefined);
  const out: { p: Pase; nivel: number }[] = [];
  const visto = new Set<number>();
  const ir = (p: Pase, nivel: number) => {
    if (visto.has(p.id)) return;
    visto.add(p.id); out.push({ p, nivel });
    lista.filter((x) => jefe(x) === p).forEach((x) => ir(x, nivel + 1));
  };
  lista.filter((p) => !jefe(p)).forEach((p) => ir(p, 0));
  lista.forEach((p) => ir(p, 0));
  return out;
}

const SANGRIA = ['', 'sm:pl-6', 'sm:pl-12', 'sm:pl-16'];
function Fila({ p, nivel, origen, bloqueado, onVista, onEditar, onAccion }: {
  p: Pase; nivel: number; origen: string; bloqueado: boolean; onVista: () => void; onEditar: () => void; onAccion: (t: 'pasar' | 'deshacer' | 'sacar') => void;
}) {
  const [abierta, setAbierta] = useState(false);
  const v = p.vista;
  const nombre = p.nombres[p.cabeza_id] || p.nombre;
  const [txt, color] = ESTADO[p.estado];
  const dudas = (v ? v.problemas.length + v.avisos.length : 0) + (p.nota?.includes('DUDA') ? 1 : 0);
  return (
    <li className={`py-3 ${SANGRIA[Math.min(nivel, 3)]}`}>
      <button className="w-full text-left flex flex-wrap items-center gap-x-3 gap-y-1" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
        <span className="font-medium text-slate-900">{nombre}</span>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${color}`}>{txt}</span>
        {!!dudas && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">{s(dudas, 'para revisar', 'para revisar')}</span>}
        <span className="text-sm text-slate-600 sm:ml-auto">{s(p.usuarios.length, 'usuario', 'usuarios')}{v && ` · ${s(v.leads.total, 'lead', 'leads')}`}</span>
        <span className="text-sm text-acento w-full sm:w-auto">{abierta ? 'Cerrar' : 'Ver'}</span>
      </button>
      {p.estado === 'corriendo' && <p className="text-sm text-sky-800 mt-1" role="status">{p.progreso || 'Pasando'}…</p>}
      {p.resultado?.error && <div className="mt-2"><Aviso tipo="error">{p.resultado.error}</Aviso></div>}
      {abierta && (
        <div className="mt-3 space-y-4">
          <p className="text-sm text-slate-600">Viene de {origen}. Depende de {v?.depende_de.nombre || p.depende_de.nombre || 'el dueño'}. Leads desde el {p.opciones.desde.split('-').reverse().join('/')}.</p>
          {p.nota && <Aviso>{p.nota}</Aviso>}
          {v ? <VistaPrevia v={v} /> : <p className="text-sm text-slate-600">Todavía no se hizo la vista previa.</p>}
          {p.vista_at && <p className="text-xs text-slate-500">Vista previa del {fecha(p.vista_at)}</p>}
          {p.estado === 'pasado' && p.resultado?.totales && <Totales r={p.resultado} cuando={p.pasado_at} />}
          <div className="flex flex-wrap gap-2">
            <Button variante="secundario" disabled={bloqueado} onClick={onVista}>Vista previa</Button>
            {p.estado !== 'pasado' && <Button variante="secundario" disabled={bloqueado} onClick={onEditar}>Editar</Button>}
            <Button disabled={bloqueado} onClick={() => onAccion('pasar')}>{p.estado === 'pasado' ? 'Repetir' : 'Pasar'}</Button>
            {p.estado === 'pasado' ? <Button variante="peligro" disabled={bloqueado} onClick={() => onAccion('deshacer')}>Deshacer</Button>
              : <Button variante="fantasma" disabled={bloqueado} onClick={() => onAccion('sacar')}>Sacar</Button>}
          </div>
        </div>
      )}
    </li>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <div><h4 className="text-sm font-semibold text-slate-800 mb-1">{titulo}</h4>{children}</div>;
}
const Lista = ({ filas }: { filas: string[] }) => <ul className="text-sm text-slate-700 list-disc pl-5 space-y-0.5">{filas.map((f, i) => <li key={i}>{f}</li>)}</ul>;

function VistaPrevia({ v }: { v: Vista }) {
  const no = (r: Rechazo) => r.detalle.map((d) => `${d.vendedor}: ${num(d.n)} de ${marca(d.marca)}`);
  return (
    <div className="space-y-4">
      {!!v.problemas.length && <Aviso tipo="error"><Lista filas={v.problemas} /></Aviso>}
      {!!v.avisos.length && <Bloque titulo="Para revisar"><Lista filas={v.avisos} /></Bloque>}
      <Bloque titulo={`Pasan ${s(v.usuarios.length, 'usuario', 'usuarios')} y ${s(v.leads.total, 'lead', 'leads')}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="font-medium py-1 pr-3">Usuario</th><th className="font-medium py-1 pr-3 hidden sm:table-cell">Rol</th><th className="font-medium py-1 pr-3 hidden sm:table-cell">Entra con</th><th className="font-medium py-1 text-right">Leads</th></tr></thead>
            <tbody>
              {v.usuarios.map((u) => (
                <tr key={u.id} className="border-t border-slate-100 align-top">
                  <td className="py-1.5 pr-3 text-slate-900 break-words">{u.nombre}
                    {u.nombre_viejo && <span className="block text-xs text-slate-500">En el viejo: {u.nombre_viejo}</span>}
                    {u.en_destino === 'se_unifica' && <span className="block text-xs text-amber-800">Se unifica con {u.unifica_con}</span>}
                    {u.en_destino === 'ya_paso' && <span className="block text-xs text-emerald-800">Ya pasó</span>}</td>
                  <td className="py-1.5 pr-3 text-slate-600 hidden sm:table-cell">{u.rol}</td>
                  <td className="py-1.5 pr-3 text-slate-600 hidden sm:table-cell break-all">{u.login}</td>
                  <td className="py-1.5 text-right tabular-nums">{num(u.leads)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloque>
      {!!v.leads.total && (
        <p className="text-sm text-slate-700">
          Por marca: {v.leads.por_marca.map((x) => `${marca(x.k)} (${num(x.n)})`).join(', ')}. Por estado: {v.leads.por_estado.map((x) => `${lindo(x.k)} (${num(x.n)})`).join(', ')}.
          {!!v.leads.ya_pasados && ` ${num(v.leads.ya_pasados)} ya habían pasado.`}
          {!!v.leads.marca_deducida && ` En ${num(v.leads.marca_deducida)} la marca se corrigió según el modelo o lo que vende el vendedor.`}
        </p>
      )}
      {!!v.no_pasan.marca.n && <Bloque titulo={`No pasan ${num(v.no_pasan.marca.n)}: el CRM nuevo no trabaja esa marca`}><Lista filas={no(v.no_pasan.marca)} /></Bloque>}
      {!!v.no_pasan.dudosos.n && <Bloque titulo={`No pasan ${num(v.no_pasan.dudosos.n)}: no se sabe la marca`}><Lista filas={no(v.no_pasan.dudosos)} /></Bloque>}
      {!!v.sin_vendedor_activo.n && <Bloque titulo={`${s(v.sin_vendedor_activo.n, 'lead', 'leads')} sin vendedor activo: ${!v.sin_vendedor_activo.pasan ? 'no pasan' : v.sin_vendedor_activo.como === 'repartir' ? 'se reparten en el equipo como rellamado' : 'pasan al supervisor'}`}><Lista filas={v.sin_vendedor_activo.detalle.map((d) => `De ${d.vendedor}: ${num(d.n)}`).concat((v.sin_vendedor_activo.reparto || []).map((d) => `Para ${d.vendedor}: ${num(d.n)}`), v.sin_vendedor_activo.sin_equipo ? [`${num(v.sin_vendedor_activo.sin_equipo)} no pasan: no queda ningún vendedor activo en su equipo`] : [])} /></Bloque>}
      {!!v.telefonos_repetidos.n && <p className="text-sm text-slate-700">{s(v.telefonos_repetidos.n, 'teléfono ya está', 'teléfonos ya están')} en el CRM nuevo: {v.telefonos_repetidos.pasan ? 'pasan igual' : 'no pasan'}.</p>}
    </div>
  );
}

function Totales({ r, cuando }: { r: Resultado; cuando: string | null }) {
  const mal = r.totales!.filter((t) => !t.ok);
  return (
    <Bloque titulo={`Totales${cuando ? ` (${fecha(cuando)})` : ''}`}>
      <p className={`text-sm mb-2 ${mal.length ? 'text-red-700' : 'text-emerald-800'}`}>{mal.length ? `${mal.length} no coinciden` : 'Todo coincide con el CRM viejo'}
        {r.leads && `. ${s(r.leads.creados, 'lead nuevo', 'leads nuevos')}, ${num(r.leads.actualizados)} actualizados${r.leads.cambiados_en_nuevo ? `, ${num(r.leads.cambiados_en_nuevo)} sin tocar porque ya se trabajaron acá` : ''}`}.</p>
      <details><summary className="text-sm text-acento cursor-pointer">Ver la comparación</summary>
        <table className="w-full text-sm mt-2"><thead><tr className="text-slate-500 text-left"><th className="font-medium">Qué</th><th className="font-medium text-right">Viejo</th><th className="font-medium text-right">Nuevo</th></tr></thead>
          <tbody>{r.totales!.filter((t) => !t.que.startsWith('Fechas')).map((t) => <tr key={t.que} className={`border-t border-slate-100 ${t.ok ? '' : 'text-red-700'}`}><td className="py-1 break-words">{t.que}</td><td className="text-right tabular-nums">{num(t.origen)}</td><td className="text-right tabular-nums">{num(t.destino)}</td></tr>)}</tbody></table>
      </details>
    </Bloque>
  );
}

function Editor({ base, pases, pase, onCerrar, onGuardado }: { base: Base; pases: Pase[]; pase: Pase | null; onCerrar: () => void; onGuardado: (p: Pase) => void }) {
  const [origen, setOrigen] = useState(pase?.origen || '');
  const [desde, setDesde] = useState(pase?.opciones.desde || base.desde);
  const [datos, setDatos] = useState<{ equipos: Equipo[]; estados: { estado: string; n: number }[] } | null>(null);
  const [equipo, setEquipo] = useState(pase ? String(pase.cabeza_id) : '');
  const [usuarios, setUsuarios] = useState<number[]>(pase?.usuarios || []);
  const [nombres, setNombres] = useState<Record<string, string>>(pase?.nombres || {});
  const [destino, setDestino] = useState(pase?.destino_slug || '');
  const [dep, setDep] = useState(pase ? clave(pase.depende_de) : 'dueno');
  const [estados, setEstados] = useState<string[] | null>(pase?.opciones.estados || null);
  const [dudosas, setDudosas] = useState(!!pase?.opciones.dudosas);
  const [inactivos, setInactivos] = useState<Opciones['inactivos'] | 'crm'>(pase?.opciones.inactivos === 'repartir' && pase.opciones.repartir_en === 'crm' ? 'crm' : pase?.opciones.inactivos || 'no');
  const [bloqueados, setBloqueados] = useState(pase?.opciones.bloqueados ?? true);
  const [roles, setRoles] = useState<Record<string, number>>(pase?.opciones.roles || {});
  const [repetidos, setRepetidos] = useState(pase?.opciones.repetidos || 'pasar');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!origen || !/^\d{4}-\d{2}-\d{2}$/.test(desde)) return;
    let vivo = true;
    setDatos(null); setError('');
    sa.get(`/pase/origenes/${origen}/equipos`, { params: { desde } }).then((r) => { if (vivo) setDatos(r.data); }).catch((e) => { if (vivo) setError(errorDe(e)); });
    return () => { vivo = false; };
  }, [origen, desde]);

  const e = datos?.equipos.find((x) => String(x.cabeza_id) === equipo);
  const elegir = (id: string) => {
    setEquipo(id);
    const x = datos?.equipos.find((y) => String(y.cabeza_id) === id);
    setUsuarios(x?.usuarios.map((u) => u.id) || []); setNombres({}); setRoles({});
  };
  const d = base.destinos.find((x) => x.slug === destino);
  // De quién puede depender: alguien que ya está en el CRM nuevo, o alguien que pasa a ese CRM
  const candidatos = useMemo(() => {
    const out: { k: string; texto: string }[] = [];
    for (const p of pases) {
      if (p.destino_slug !== destino || p.id === pase?.id) continue;
      for (const u of p.vista?.usuarios || [{ id: p.cabeza_id, nombre: p.nombres[p.cabeza_id] || p.nombre, rol: '' }]) if (!/vendedor|asesor/i.test(u.rol)) out.push({ k: `origen:${p.origen}:${u.id}`, texto: `${u.nombre} (pasa también)` });
    }
    for (const u of d?.usuarios || []) if (!/vendedor|asesor/i.test(u.rol || '')) out.push({ k: `destino:${u.id}`, texto: `${u.name} (${u.rol || 'ya está'})` });
    if (dep !== 'dueno' && !out.some((c) => c.k === dep)) out.push({ k: dep, texto: pase?.depende_de.nombre || dep });
    return out;
  }, [pases, destino, d, pase, dep]);

  const activos = estados ?? base.en_trabajo;
  const guardar = async () => {
    setGuardando(true); setError('');
    const [tipo, a, b] = dep.split(':');
    const cuerpo = {
      origen, cabeza_id: Number(equipo), nombre: e?.nombre || pase?.nombre, destino_slug: destino, usuarios, nombres,
      depende_de: tipo === 'dueno' ? { tipo } : { tipo, id: Number(b || a), ...(b ? { origen: a } : {}), nombre: candidatos.find((c) => c.k === dep)?.texto.replace(/ \([^)]*\)$/, '') },
      opciones: { desde, estados, dudosas, inactivos: inactivos === 'crm' ? 'repartir' : inactivos, repartir_en: inactivos === 'crm' ? 'crm' : 'equipo', repetidos, bloqueados, roles }, nota: pase?.nota || null,
    };
    try {
      const r = pase ? await sa.patch(`/pase/${pase.id}`, cuerpo) : await sa.post('/pase', cuerpo);
      onGuardado(r.data.pase);
    } catch (x) { setError(errorDe(x)); setGuardando(false); }
  };

  return (
    <Card titulo={pase ? `Editar ${pase.nombre}` : 'Agregar equipo'} accion={<Button variante="fantasma" className="!py-1.5" onClick={onCerrar}>Volver</Button>}>
      <div className="space-y-5">
        {error && <Aviso tipo="error">{error}</Aviso>}
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="CRM de origen"><Select value={origen} disabled={!!pase} onChange={(x) => { setOrigen(x.target.value); setEquipo(''); setUsuarios([]); setEstados(null); }}>
            <option value="">Elegí…</option>{base.origenes.map((o) => <option key={o.clave} value={o.clave} disabled={!o.conectado}>{o.nombre}{o.conectado ? '' : ' (sin acceso)'}</option>)}</Select></Field>
          <Field label="Leads desde"><Input type="date" value={desde} onChange={(x) => setDesde(x.target.value)} /></Field>
          <Field label="Equipo"><Select value={equipo} disabled={!datos} onChange={(x) => elegir(x.target.value)}>
            <option value="">{origen && !datos && !error ? 'Leyendo el CRM viejo…' : 'Elegí…'}</option>
            {datos?.equipos.map((x) => <option key={`${x.tipo}${x.cabeza_id}`} value={x.cabeza_id}>{x.nombre} · {x.rol} · {x.usuarios.length} usuarios · {num(x.leads)} leads{x.gerente && x.gerente !== x.nombre ? ` · de ${x.gerente}` : ''}</option>)}</Select></Field>
          <Field label="CRM de destino" ayuda={d ? `Trabaja: ${d.marcas.map(marca).join(', ') || 'todas las marcas'}` : undefined}><Select value={destino} onChange={(x) => { setDestino(x.target.value); setDep('dueno'); }}>
            <option value="">Elegí…</option>{base.destinos.map((x) => <option key={x.slug} value={x.slug}>{x.nombre}</option>)}</Select></Field>
          <Field label="Va a depender de"><Select value={dep} disabled={!destino} onChange={(x) => setDep(x.target.value)}>
            <option value="dueno">El dueño</option>{candidatos.map((c) => <option key={c.k} value={c.k}>{c.texto}</option>)}</Select></Field>
        </div>

        {e && (
          <fieldset>
            <legend className="text-sm font-medium text-slate-700 mb-2">Quiénes pasan ({usuarios.length} de {e.usuarios.length})</legend>
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {e.usuarios.map((u) => {
                const si = usuarios.includes(u.id);
                return (
                  <li key={u.id} className="p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="flex items-center gap-3 flex-1 min-w-0 text-sm">
                      <input type="checkbox" className="w-5 h-5 shrink-0" checked={si} onChange={() => setUsuarios(si ? usuarios.filter((x) => x !== u.id) : [...usuarios, u.id])} />
                      <span className="min-w-0 break-words"><span className="font-medium text-slate-900">{u.name}</span> <span className="text-slate-600">{u.rol} · {num(u.leads)} en trabajo · {num(u.vendidos)} vendidos</span></span>
                    </label>
                    {si && d?.roles && <Select className="sm:!w-44" aria-label={`Rol de ${u.name} en el CRM nuevo`} value={roles[u.id] || ''} onChange={(x) => { const r = { ...roles }; if (x.target.value) r[u.id] = Number(x.target.value); else delete r[u.id]; setRoles(r); }}>
                      <option value="">Mismo rol</option>{d.roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}</Select>}
                    {si && <Input className="sm:!w-60" aria-label={`Nombre de ${u.name} en el CRM nuevo`} placeholder="Otro nombre en el CRM nuevo" value={nombres[u.id] || ''} onChange={(x) => setNombres({ ...nombres, [u.id]: x.target.value })} />}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}

        {datos && (
          <fieldset>
            <legend className="text-sm font-medium text-slate-700 mb-2">Estados que pasan</legend>
            <div className="flex flex-wrap gap-2">
              {datos.estados.map(({ estado, n }) => {
                const si = activos.includes(estado);
                return <button type="button" key={estado} aria-pressed={si} onClick={() => setEstados(si ? activos.filter((x) => x !== estado) : [...activos, estado])}
                  className={`px-3 py-2 rounded-full text-sm border ${si ? 'bg-acento text-white border-acento' : 'bg-white text-slate-700 border-slate-300'}`}>{lindo(estado)} ({num(n)})</button>;
              })}
            </div>
            <p className="text-xs text-slate-500 mt-2">Por defecto pasan solo nuevo, contactado, interesado, negociación y vendido. Los vendidos de vendedores inactivos no se reparten: quedan a cargo del supervisor con el nombre de quien vendió. La cantidad es de todo el CRM viejo.</p>
          </fieldset>
        )}

        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Leads de vendedores inactivos"><Select value={inactivos} onChange={(x) => setInactivos(x.target.value as Opciones['inactivos'] | 'crm')}><option value="no">No pasan</option><option value="repartir">Se reparten en el equipo (rellamado)</option><option value="crm">Se reparten entre los otros equipos (rellamado)</option><option value="supervisor">Pasan al supervisor</option></Select></Field>
          <Field label="Teléfonos que ya están en el nuevo"><Select value={repetidos} onChange={(x) => setRepetidos(x.target.value as Opciones['repetidos'])}><option value="pasar">Pasan igual</option><option value="saltear">No pasan</option></Select></Field>
          <Field label="Leads sin marca clara"><Select value={dudosas ? 'si' : 'no'} onChange={(x) => setDudosas(x.target.value === 'si')}><option value="no">No pasan</option><option value="si">Pasan sin marca</option></Select></Field>
        </div>

        <label className="flex items-center gap-3 text-sm text-slate-700">
          <input type="checkbox" className="w-5 h-5 shrink-0" checked={bloqueados} onChange={(x) => setBloqueados(x.target.checked)} />
          Los usuarios pasan bloqueados: no pueden entrar hasta que los desbloquees
        </label>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button variante="secundario" onClick={onCerrar}>Cancelar</Button>
          <Button disabled={guardando || !origen || !equipo || !destino || !usuarios.length} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar y ver la vista previa'}</Button>
        </div>
      </div>
    </Card>
  );
}
const clave = (d: Depende) => (d.tipo === 'dueno' ? 'dueno' : d.tipo === 'origen' ? `origen:${d.origen}:${d.id}` : `destino:${d.id}`);
