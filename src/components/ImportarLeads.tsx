/**
 * Importar leads desde Excel o CSV (POST /api/leads/importar):
 * archivo -> columnas (sugeridas, se pueden cambiar) -> resumen (válidos, ya cargados, repetidos,
 * inválidos) -> a quién se asignan y qué hacer con los ya cargados -> importar.
 */
import { useState } from 'react';
import { api } from '../api';
import { avisar, mensajeDeError } from '../ui/avisos';
import Dialogo from '../ui/Dialogo';

type Mapeo = Record<string, number | ''>;
type Resumen = { filas: number; validos: number; yaCargados: number; repetidosArchivo: number; invalidos: number; aCargar: number };
type Usuario = { id: number; name: string };

const ETIQUETAS: Record<string, string> = {
  nombre: 'Nombre *', apellido: 'Apellido', telefono: 'Teléfono *', modelo: 'Modelo / interés', marca: 'Marca', fuente: 'Fuente',
  formaPago: 'Forma de pago', estado: 'Estado', notas: 'Notas', email: 'Email', localidad: 'Localidad', vendedor: 'Vendedor (email o nombre)',
};
const leerBase64 = (f: File) => new Promise<string>((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => mal(r.error);
  r.readAsDataURL(f);
});
const sel = 'w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm';

export default function ImportarLeads({ vendedores, soloYo, onCerrar, onImportado }: {
  vendedores: Usuario[]; soloYo: boolean; onCerrar: () => void; onImportado: (creados: number) => void;
}) {
  const [archivo, setArchivo] = useState<{ nombre: string; base64: string } | null>(null);
  const [columnas, setColumnas] = useState<string[]>([]);
  const [campos, setCampos] = useState<string[]>([]);
  const [ejemplo, setEjemplo] = useState<string[][]>([]);
  const [mapeo, setMapeo] = useState<Mapeo>({});
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [invalidos, setInvalidos] = useState<{ fila: number; motivo: string }[]>([]);
  const [asignacion, setAsignacion] = useState(soloYo ? 'yo' : 'reparto');
  const [vendedorId, setVendedorId] = useState('');
  const [fuente, setFuente] = useState('');
  const [duplicados, setDuplicados] = useState<'saltear' | 'cargar'>('saltear');
  const [ocupado, setOcupado] = useState(false);

  const limpio = (m: Mapeo) => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== '' && v !== undefined));

  async function elegir(f: File | undefined) {
    if (!f) return;
    setOcupado(true); setResumen(null);
    try {
      const a = { nombre: f.name, base64: await leerBase64(f) };
      const r = await api.post('/leads/importar', a, { timeout: 120000 });
      setArchivo(a); setColumnas(r.data.columnas); setCampos(r.data.campos); setEjemplo(r.data.ejemplo || []); setMapeo(r.data.mapeo || {});
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  }

  async function revisar() {
    if (!archivo) return;
    setOcupado(true);
    try {
      const r = await api.post('/leads/importar', { ...archivo, mapeo: limpio(mapeo), duplicados }, { timeout: 120000 });
      setResumen(r.data.resumen); setInvalidos(r.data.invalidos || []);
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  }

  async function importar() {
    if (!archivo) return;
    setOcupado(true);
    try {
      const r = await api.post('/leads/importar', {
        ...archivo, mapeo: limpio(mapeo), duplicados, asignacion, vendedor_id: vendedorId ? Number(vendedorId) : undefined, fuente: fuente || undefined, confirmar: true,
      }, { timeout: 600000 });
      avisar(`Listo: se importaron ${r.data.creados} leads${r.data.salteados ? ` (${r.data.salteados} salteados)` : ''}`, 'ok');
      onImportado(r.data.creados);
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-2 sm:p-4" onClick={onCerrar}>
      <Dialogo onClose={onCerrar} etiqueta="Importar leads" className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl bg-white p-4 sm:p-5 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-gray-900">Importar leads</h2>
        <label className="block text-sm">Archivo Excel (.xlsx) o CSV. La primera fila tiene que ser el encabezado.
          <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={ocupado} onChange={(e) => elegir(e.target.files?.[0])} className="mt-1 block w-full text-sm" aria-label="Archivo para importar" />
        </label>

        {columnas.length > 0 && (
          <>
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">¿Qué columna es cada dato?</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {campos.map((c) => (
                  <label key={c} className="text-xs text-gray-600">{ETIQUETAS[c] || c}
                    <select className={sel} value={mapeo[c] ?? ''} aria-label={`Columna de ${ETIQUETAS[c] || c}`}
                      onChange={(e) => { setMapeo({ ...mapeo, [c]: e.target.value === '' ? '' : Number(e.target.value) }); setResumen(null); }}>
                      <option value="">— no está —</option>
                      {columnas.map((col, i) => <option key={i} value={i}>{col}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </div>
            {ejemplo.length > 0 && (
              <div className="overflow-x-auto border rounded-lg">
                <table className="text-xs w-full">
                  <thead><tr className="bg-gray-50">{columnas.map((c, i) => <th key={i} className="px-2 py-1 text-left font-medium whitespace-nowrap">{c}</th>)}</tr></thead>
                  <tbody>{ejemplo.slice(0, 3).map((f, i) => <tr key={i} className="border-t">{columnas.map((_, j) => <td key={j} className="px-2 py-1 whitespace-nowrap">{f[j]}</td>)}</tr>)}</tbody>
                </table>
              </div>
            )}
            <label className="block text-sm">Los teléfonos que ya están en el CRM
              <select className={sel} value={duplicados} onChange={(e) => { setDuplicados(e.target.value as 'saltear' | 'cargar'); setResumen(null); }}>
                <option value="saltear">No se cargan de nuevo (recomendado)</option>
                <option value="cargar">Se cargan igual como leads nuevos</option>
              </select>
            </label>
            {!resumen ? (
              <button type="button" disabled={ocupado} onClick={revisar} className="px-4 py-2 rounded-lg bg-gray-900 text-white text-sm disabled:opacity-60">
                {ocupado ? 'Revisando…' : 'Revisar'}
              </button>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg bg-green-50 p-2"><p className="text-xl font-bold text-green-700">{resumen.aCargar}</p><p className="text-xs text-gray-600">se van a cargar</p></div>
                  <div className="rounded-lg bg-amber-50 p-2"><p className="text-xl font-bold text-amber-700">{resumen.yaCargados}</p><p className="text-xs text-gray-600">ya estaban en el CRM</p></div>
                  <div className="rounded-lg bg-gray-50 p-2"><p className="text-xl font-bold text-gray-700">{resumen.repetidosArchivo}</p><p className="text-xs text-gray-600">repetidos en el archivo</p></div>
                  <div className="rounded-lg bg-red-50 p-2"><p className="text-xl font-bold text-red-700">{resumen.invalidos}</p><p className="text-xs text-gray-600">sin nombre o teléfono</p></div>
                </div>
                {invalidos.length > 0 && <p className="text-xs text-gray-500">Filas con problemas: {invalidos.slice(0, 10).map((x) => `${x.fila} (${x.motivo})`).join(', ')}{invalidos.length > 10 ? '…' : ''}</p>}
                {!soloYo && (
                  <label className="block text-sm">¿A quién se asignan?
                    <select className={sel} value={asignacion} onChange={(e) => setAsignacion(e.target.value)}>
                      <option value="reparto">Reparto automático (como los leads que entran solos)</option>
                      <option value="vendedor">Todos a un vendedor</option>
                      {mapeo.vendedor !== undefined && mapeo.vendedor !== '' && <option value="columna">Según la columna "vendedor" del archivo</option>}
                      <option value="yo">A mí</option>
                    </select>
                  </label>
                )}
                {asignacion === 'vendedor' && (
                  <label className="block text-sm">Vendedor
                    <select className={sel} value={vendedorId} onChange={(e) => setVendedorId(e.target.value)}>
                      <option value="">Elegí…</option>
                      {vendedores.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </label>
                )}
                <label className="block text-sm">Fuente (si el archivo no la trae)
                  <input className={sel} value={fuente} onChange={(e) => setFuente(e.target.value)} placeholder="importacion" />
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={onCerrar} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Cancelar</button>
                  <button type="button" disabled={ocupado || !resumen.aCargar || (asignacion === 'vendedor' && !vendedorId)} onClick={importar}
                    className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60">
                    {ocupado ? 'Importando…' : `Importar ${resumen.aCargar} leads`}
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {!columnas.length && (
          <div className="flex justify-end"><button type="button" onClick={onCerrar} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Cerrar</button></div>
        )}
      </Dialogo>
    </div>
  );
}
