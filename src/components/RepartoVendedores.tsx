/**
 * Pausar los leads de un vendedor y marcas por vendedor (GET/PUT /api/reparto/vendedores).
 * Pausado: no recibe nada del reparto automático (bot, Sheets, Zapier, Meta, web, altas sin vendedor).
 * Marcas: si se eligen, solo recibe leads de esas marcas; "Todas" = sin filtro.
 * La lista sale según el alcance del rol (su equipo o todos); editar pide reparto.editar.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { avisar, mensajeDeError } from '../ui/avisos';

type Marca = { id: string; label: string };
type Vendedor = {
  id: number; nombre: string; activo: boolean; pausado: boolean; jefe: string | null;
  rol: { nombre: string | null; color: string | null }; marcas: string[] | null;
};

export default function RepartoVendedores() {
  const [datos, setDatos] = useState<{ marcas: Marca[]; puedeEditar: boolean; vendedores: Vendedor[] } | null>(null);
  const [error, setError] = useState('');
  const [busca, setBusca] = useState('');
  const [guardando, setGuardando] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await api.get('/reparto/vendedores');
      setDatos(r.data);
      setError('');
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar el reparto por vendedor'));
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const actualizar = (id: number, cambio: Partial<Vendedor>) =>
    setDatos((d) => (d ? { ...d, vendedores: d.vendedores.map((v) => (v.id === id ? { ...v, ...cambio } : v)) } : d));

  const pausar = async (v: Vendedor) => {
    setGuardando(v.id);
    try {
      await api.put(`/reparto/vendedores/${v.id}/pausa`, { pausado: !v.pausado });
      actualizar(v.id, { pausado: !v.pausado });
      avisar(!v.pausado ? `${v.nombre} no recibe leads nuevos` : `${v.nombre} vuelve a recibir leads`);
    } catch (e) {
      avisar(mensajeDeError(e), 'error');
    } finally {
      setGuardando(null);
    }
  };

  const cambiarMarca = async (v: Vendedor, marca: string | null) => {
    if (!datos) return;
    let nuevas: string[] | null;
    if (marca === null) nuevas = null;
    else {
      const actuales = v.marcas ?? [];
      nuevas = actuales.includes(marca) ? actuales.filter((m) => m !== marca) : [...actuales, marca];
      if (!nuevas.length || nuevas.length === datos.marcas.length) nuevas = null;
    }
    setGuardando(v.id);
    try {
      await api.put(`/reparto/vendedores/${v.id}/marcas`, { marcas: nuevas });
      actualizar(v.id, { marcas: nuevas });
    } catch (e) {
      avisar(mensajeDeError(e), 'error');
    } finally {
      setGuardando(null);
    }
  };

  if (error) return <div className="bg-white rounded-xl shadow-lg p-6 text-sm text-red-600">{error}</div>;
  if (!datos) return <div className="bg-white rounded-xl shadow-lg p-6 text-sm text-gray-500">Cargando vendedores…</div>;

  const conMarcas = datos.marcas.length > 1;
  const q = busca.trim().toLowerCase();
  const lista = datos.vendedores.filter((v) => !q || v.nombre.toLowerCase().includes(q) || (v.jefe || '').toLowerCase().includes(q));
  const pausados = datos.vendedores.filter((v) => v.pausado && v.activo).length;

  const chipsMarca = (v: Vendedor) => (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" disabled={!datos.puedeEditar || guardando === v.id} onClick={() => cambiarMarca(v, null)}
        aria-pressed={v.marcas === null}
        className={`px-2 py-0.5 rounded-full text-xs border ${v.marcas === null ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-600 hover:bg-gray-50'} disabled:opacity-60`}>
        Todas
      </button>
      {datos.marcas.map((m) => {
        const on = v.marcas?.includes(m.id) ?? false;
        return (
          <button key={m.id} type="button" disabled={!datos.puedeEditar || guardando === v.id} onClick={() => cambiarMarca(v, m.id)}
            aria-pressed={on}
            className={`px-2 py-0.5 rounded-full text-xs border ${on ? 'bg-blue-100 text-blue-800 border-blue-300' : 'border-gray-300 text-gray-600 hover:bg-gray-50'} disabled:opacity-60`}>
            {m.label}
          </button>
        );
      })}
    </div>
  );

  const botonPausa = (v: Vendedor) => (
    <button type="button" disabled={!datos.puedeEditar || guardando === v.id || !v.activo} onClick={() => pausar(v)}
      aria-label={`${v.pausado ? 'Reanudar' : 'Pausar'} leads de ${v.nombre}`}
      className={`px-3 py-1 rounded-lg text-xs font-medium ${v.pausado ? 'bg-amber-100 text-amber-800 hover:bg-amber-200' : 'bg-green-100 text-green-800 hover:bg-green-200'} disabled:opacity-60`}>
      {!v.activo ? 'Dado de baja' : v.pausado ? 'Pausado · reanudar' : 'Recibe · pausar'}
    </button>
  );

  return (
    <div className="bg-white rounded-xl shadow-lg p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-gray-800">Pausas{conMarcas ? ' y marcas' : ''} por vendedor</h3>
          <p className="text-sm text-gray-500">
            Un vendedor pausado no recibe leads nuevos de ningún canal.{conMarcas ? ' Con marcas elegidas, solo recibe leads de esas marcas.' : ''}
            {pausados > 0 && <span className="ml-1 font-medium text-amber-700">{pausados} pausado{pausados > 1 ? 's' : ''}.</span>}
          </p>
        </div>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar vendedor o jefe"
          aria-label="Buscar vendedor" className="w-full sm:w-64 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
      </div>

      {!datos.vendedores.length ? (
        <p className="text-sm text-gray-500">No hay vendedores que reciban leads {datos.puedeEditar ? 'en tu alcance' : ''}.</p>
      ) : !lista.length ? (
        <p className="text-sm text-gray-500">Ningún vendedor coincide con la búsqueda.</p>
      ) : (
        <>
          {/* Celular */}
          <div className="md:hidden space-y-2">
            {lista.map((v) => (
              <div key={v.id} className={`border rounded-lg p-3 space-y-2 ${v.activo ? '' : 'opacity-60'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-800 truncate">{v.nombre}</p>
                    <p className="text-xs text-gray-500 truncate">{v.jefe ? `Equipo de ${v.jefe}` : 'Sin jefe'}</p>
                  </div>
                  {botonPausa(v)}
                </div>
                {conMarcas && chipsMarca(v)}
              </div>
            ))}
          </div>
          {/* Computadora */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2 pr-3 font-medium">Vendedor</th>
                  <th className="py-2 pr-3 font-medium">Equipo</th>
                  <th className="py-2 pr-3 font-medium">Recibe leads</th>
                  {conMarcas && <th className="py-2 font-medium">Marcas que recibe</th>}
                </tr>
              </thead>
              <tbody>
                {lista.map((v) => (
                  <tr key={v.id} className={`border-b last:border-0 ${v.activo ? '' : 'opacity-60'}`}>
                    <td className="py-2 pr-3 font-medium text-gray-800">{v.nombre}</td>
                    <td className="py-2 pr-3 text-gray-600">{v.jefe || '—'}</td>
                    <td className="py-2 pr-3">{botonPausa(v)}</td>
                    {conMarcas && <td className="py-2">{chipsMarca(v)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
