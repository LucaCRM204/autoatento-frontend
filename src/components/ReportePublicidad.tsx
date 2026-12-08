/**
 * Tablero: leads y ventas por canal de marketing (Google Ads, Meta Ads,
 * Instagram...), por campaña y por anuncio (qué publicidad trae clientes).
 * Sale de GET /api/leads/reporte-publicidad, con los mismos permisos que la
 * lista (cada uno ve lo de su equipo). El canal elegido filtra campañas y anuncios.
 */
import { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { api } from '../api';
import { mensajeDeError } from '../ui/avisos';
import { etiquetaCanal, SIN_CANAL } from '../ficha/canales';

type Fila = { leads: number; ventas: number; campania?: string | null; anuncio?: string; canal?: string | null; canal_label?: string };
type Datos = { por_canal: Fila[]; por_campania: Fila[]; por_anuncio: Fila[] };

const pct = (f: Fila) => (f.leads ? `${((f.ventas / f.leads) * 100).toFixed(1)}%` : '—');

function Tabla({ titulo, filas, nombre }: { titulo: string; filas: Fila[]; nombre: (f: Fila) => string }) {
  return (
    <div className="min-w-0">
      <h4 className="mb-2 text-sm font-semibold text-gray-700">{titulo}</h4>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Nombre</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Leads</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Ventas</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Conversión</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filas.map((f, i) => (
              <tr key={i}>
                <td className="max-w-[14rem] break-words px-3 py-2 text-gray-900">
                  {nombre(f)}
                  {f.anuncio && f.campania && <div className="text-xs text-gray-500">{f.campania}</div>}
                </td>
                <td className="px-3 py-2 text-right font-medium">{f.leads}</td>
                <td className="px-3 py-2 text-right font-medium text-green-700">{f.ventas}</td>
                <td className="px-3 py-2 text-right">{pct(f)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ReportePublicidad({ desde, hasta, venta }: { desde: string; hasta: string; venta: string }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [canal, setCanal] = useState('');
  // Las opciones del filtro salen del total del período (sin filtrar), para no perderlas al elegir una
  const [canales, setCanales] = useState<Fila[]>([]);

  useEffect(() => {
    let vivo = true;
    setDatos(null);
    setError('');
    api.get('/leads/reporte-publicidad', { params: { desde, hasta, ...(canal ? { canal } : {}) } })
      .then((r) => {
        if (!vivo) return;
        const d = { por_canal: r.data.por_canal || [], por_campania: r.data.por_campania || [], por_anuncio: r.data.por_anuncio || [] };
        setDatos(d);
        setCanales(d.por_canal);
      })
      .catch((e) => { if (vivo) setError(mensajeDeError(e, 'No se pudo cargar el reporte de publicidad.')); });
    return () => { vivo = false; };
  }, [desde, hasta, canal]);
  const nombreCanal = (f: Fila) => f.canal_label || etiquetaCanal(f.canal);

  return (
    <section aria-labelledby="titulo-publicidad" className="bg-white rounded-xl shadow-lg p-4 sm:p-6">
      <h3 id="titulo-publicidad" className="mb-1 flex items-center gap-2 text-xl font-semibold text-gray-800"><Megaphone size={20} /> Publicidad</h3>
      <p className="mb-4 text-sm text-gray-600">Leads y {venta.toLowerCase()} por canal, por campaña y por anuncio, en el período elegido arriba (por fecha de entrada).</p>
      {error ? (
        <p role="alert" className="text-sm text-red-700">{error}</p>
      ) : !datos ? (
        <p role="status" className="text-sm text-gray-600">Cargando el reporte…</p>
      ) : (
        <div className="space-y-4">
          {datos.por_canal.length > 0 && <Tabla titulo="Por canal" filas={datos.por_canal} nombre={nombreCanal} />}
          <div className="flex flex-wrap items-end gap-2">
            <label htmlFor="reporte-canal" className="text-sm font-medium text-gray-700">Campañas y anuncios del canal</label>
            <select id="reporte-canal" value={canal} onChange={(e) => setCanal(e.target.value)}
              className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500">
              <option value="">Todos</option>
              {canales.filter((f) => f.canal).map((f) => <option key={f.canal!} value={f.canal!}>{nombreCanal(f)}</option>)}
              <option value={SIN_CANAL}>Sin dato</option>
            </select>
          </div>
          {!datos.por_campania.length ? (
            <p className="text-sm text-gray-600">{canal ? 'Ese canal no tiene leads con datos de campaña en este período.' : 'Todavía no hay leads con datos de campaña en este período. Aparecen solos cuando entran desde anuncios de Meta (a WhatsApp o con formulario) o desde la web con UTM.'}</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <Tabla titulo="Por campaña" filas={datos.por_campania} nombre={(f) => f.campania || 'Sin campaña'} />
              {datos.por_anuncio.length > 0 && <Tabla titulo="Por anuncio" filas={datos.por_anuncio} nombre={(f) => f.anuncio || 'Sin nombre'} />}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
