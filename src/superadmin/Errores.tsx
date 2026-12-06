/**
 * Panel superadmin > Errores: lo que falló en el backend y en el navegador de
 * los usuarios, con tenant, usuario, ruta y stack. Un error repetido suma "veces".
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Input, Select, Aviso, Confirmar } from './ui';
import { fecha, toast } from './formato';
import { ir } from './nav';

interface ErrorReg {
  id: number; origen: 'back' | 'front'; tenant_id: number | null; tenant_slug: string | null; user_id: number | null; user_email: string | null;
  metodo: string | null; ruta: string | null; status: number | null; mensaje: string; stack: string | null; user_agent: string | null;
  extra: Record<string, unknown> | null; veces: number; resuelto: number; created_at: string; ultimo_at: string;
}

const POR_PAGINA = 30;

export default function Errores() {
  const [f, setF] = useState({ origen: '', resuelto: '0', q: '' });
  const [buscar, setBuscar] = useState('');
  const [pagina, setPagina] = useState(1);
  const [d, setD] = useState<{ total: number; errores: ErrorReg[]; ultimas_24h: number } | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [confirmar, setConfirmar] = useState(false);

  const cargar = useCallback(() => {
    setCargando(true);
    sa.get('/errores', { params: { ...f, q: buscar || undefined, origen: f.origen || undefined, pagina, limite: POR_PAGINA } })
      .then((r) => { setD(r.data); setError(''); })
      .catch((e) => setError(errorDe(e)))
      .finally(() => setCargando(false));
  }, [f, buscar, pagina]);
  useEffect(cargar, [cargar]);

  const resolver = async (id: number) => {
    try {
      await sa.post(`/errores/${id}/resolver`);
      toast('Marcado como resuelto');
      cargar();
    } catch (e) {
      toast(errorDe(e), 'error');
    }
  };
  const resolverTodos = async () => {
    setConfirmar(false);
    try {
      const r = await sa.post('/errores/resolver-todos');
      toast(`${r.data.resueltos} errores marcados como resueltos`);
      cargar();
    } catch (e) {
      toast(errorDe(e), 'error');
    }
  };

  const paginas = d ? Math.max(1, Math.ceil(d.total / POR_PAGINA)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Errores</h1>
          {d && <p className="text-sm text-slate-500">{d.ultimas_24h} sin resolver en las últimas 24 h</p>}
        </div>
        {f.resuelto === '0' && !!d?.total && <Button variante="secundario" onClick={() => setConfirmar(true)}>Marcar todos como resueltos</Button>}
      </div>

      <Card>
        <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); setPagina(1); setBuscar(f.q.trim()); }}>
          <Select aria-label="Origen" value={f.origen} onChange={(e) => { setPagina(1); setF({ ...f, origen: e.target.value }); }}>
            <option value="">Back y front</option><option value="back">Backend</option><option value="front">Navegador</option>
          </Select>
          <Select aria-label="Estado" value={f.resuelto} onChange={(e) => { setPagina(1); setF({ ...f, resuelto: e.target.value }); }}>
            <option value="0">Sin resolver</option><option value="1">Resueltos</option><option value="">Todos</option>
          </Select>
          <Input aria-label="Buscar" placeholder="Buscar en mensaje o ruta" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          <Button type="submit" variante="secundario">Buscar</Button>
        </form>
      </Card>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {!d && !error && <p className="text-sm text-slate-500">Cargando…</p>}
      {d && d.errores.length === 0 && (
        <Card><p className="text-sm text-slate-500">
          {f.resuelto === '0' && !buscar ? 'No hay errores sin resolver. Cuando algo falle en el backend o en el navegador de un usuario, aparece acá con el tenant, el usuario y el detalle.' : 'No hay errores con estos filtros.'}
        </p></Card>
      )}
      {d && d.errores.length > 0 && (
        <ul className={`space-y-2 ${cargando ? 'opacity-60' : ''}`}>
          {d.errores.map((e) => (
            <li key={e.id} className="bg-white rounded-xl border border-slate-200 p-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <button className="min-w-0 flex-1 text-left" onClick={() => setAbierto(abierto === e.id ? null : e.id)} aria-expanded={abierto === e.id}>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`px-2 py-0.5 rounded-full font-semibold ${e.origen === 'back' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{e.origen === 'back' ? 'Backend' : 'Navegador'}</span>
                    {e.veces > 1 && <span className="font-semibold text-slate-700">×{e.veces}</span>}
                    <span>{fecha(e.ultimo_at)}</span>
                    {e.tenant_slug && <span>· {e.tenant_slug}</span>}
                    {e.user_email && <span>· {e.user_email}</span>}
                  </div>
                  <p className="mt-1 font-medium text-slate-900 break-words">{e.mensaje}</p>
                  <p className="text-xs text-slate-500 break-all">{e.metodo ? `${e.metodo} ` : ''}{e.ruta || '—'}{e.status ? ` · ${e.status}` : ''}</p>
                </button>
                <div className="flex gap-2">
                  {e.tenant_id && <Button variante="fantasma" onClick={() => ir(`/t/${e.tenant_id}`)}>Tenant</Button>}
                  {!e.resuelto && <Button variante="secundario" onClick={() => resolver(e.id)}>Resuelto</Button>}
                </div>
              </div>
              {abierto === e.id && (
                <div className="mt-3 space-y-2">
                  {e.stack && <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100 whitespace-pre-wrap">{e.stack}</pre>}
                  {e.extra && <pre className="overflow-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{JSON.stringify(e.extra, null, 2)}</pre>}
                  {e.user_agent && <p className="text-xs text-slate-500 break-all">{e.user_agent}</p>}
                  <p className="text-xs text-slate-500">Primera vez: {fecha(e.created_at)}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {d && paginas > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button variante="secundario" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
          <span>Página {pagina} de {paginas}</span>
          <Button variante="secundario" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</Button>
        </div>
      )}
      <Confirmar abierto={confirmar} titulo="¿Marcar todos los errores como resueltos?" confirmarTexto="Marcar resueltos"
        texto="Desaparecen de la lista de sin resolver. Si vuelven a pasar, aparecen de nuevo."
        onCancelar={() => setConfirmar(false)} onConfirmar={resolverTodos} />
    </div>
  );
}
