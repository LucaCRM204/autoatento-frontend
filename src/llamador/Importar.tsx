/**
 * Carga de la base de leads fríos: Excel o CSV -> mapeo de columnas -> resumen (válidos, duplicados,
 * inválidos, Registro No Llame, "no llamar más") -> check "son leads propios" -> carga.
 */
import { useState } from 'react';
import { llamador, leerBase64, type Campania, type Mapeo, type ResumenImport } from './api';
import { Aviso, Boton, Campo, Dato, Tarjeta, input } from './ui';
import { avisar, mensajeDeError } from '../ui/avisos';

const CAMPOS: Array<{ k: string; t: string }> = [
  { k: 'nombre', t: 'Nombre' }, { k: 'apellido', t: 'Apellido' }, { k: 'telefono', t: 'Teléfono (obligatorio)' }, { k: 'consulta', t: 'Qué consultó' },
  { k: 'cuando', t: 'Cuándo' }, { k: 'con_quien', t: 'Con quién habló' }, { k: 'notas', t: 'Notas' },
];

export default function Importar({ campania, onCargada }: { campania: Campania; onCargada: () => void }) {
  const [archivo, setArchivo] = useState<{ nombre: string; base64: string } | null>(null);
  const [columnas, setColumnas] = useState<string[]>([]);
  const [ejemplo, setEjemplo] = useState<string[][]>([]);
  const [mapeo, setMapeo] = useState<Mapeo>({});
  const [resumen, setResumen] = useState<ResumenImport | null>(null);
  const [invalidos, setInvalidos] = useState<Array<{ fila: number; telefono: string; motivo: string }>>([]);
  const [propios, setPropios] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function elegir(f: File | undefined) {
    if (!f) return;
    setOcupado(true); setResumen(null); setPropios(false);
    try {
      const a = { nombre: f.name, base64: await leerBase64(f) };
      const r = await llamador.importar(campania.id, a);
      setArchivo(a); setColumnas(r.columnas || []); setMapeo(r.mapeo || {}); setEjemplo((r.ejemplo || []) as string[][]);
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  }

  const usados = new Set(CAMPOS.map((c) => mapeo[c.k]).filter((v) => v !== undefined && v !== null && v !== ('' as unknown)));
  const mapeoFinal = (): Mapeo => ({ ...mapeo, extra: columnas.map((_, i) => i).filter((i) => !usados.has(i)) });

  async function revisar() {
    if (!archivo) return;
    setOcupado(true);
    try {
      const r = await llamador.importar(campania.id, { ...archivo, mapeo: mapeoFinal() });
      setResumen(r.resumen || null); setInvalidos(r.invalidos || []);
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  }

  async function cargar() {
    if (!archivo) return;
    setOcupado(true);
    try {
      const r = await llamador.importar(campania.id, { ...archivo, mapeo: mapeoFinal(), confirmar: true, propios });
      avisar(`Listo: se cargaron ${r.cargados} contactos`, 'ok');
      setArchivo(null); setResumen(null); setColumnas([]);
      onCargada();
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  }

  return (
    <Tarjeta titulo="Cargar base de leads fríos">
      <div className="space-y-4">
        <Aviso>Solo leads propios: gente que alguna vez te contactó o te compró. No se pueden usar bases compradas. Los teléfonos se normalizan (+54 9 …) y se sacan duplicados, inválidos, los del Registro No Llame y los que pidieron no ser llamados.</Aviso>
        <input type="file" accept=".xlsx,.csv,.txt" disabled={ocupado} onChange={(e) => elegir(e.target.files?.[0])} className="text-sm" />
        {columnas.length > 0 && (
          <>
            <div className="grid gap-3 md:grid-cols-4">
              {CAMPOS.map((c) => (
                <Campo key={c.k} t={c.t}>
                  <select className={input} value={mapeo[c.k] === undefined ? '' : String(mapeo[c.k])} onChange={(e) => { setResumen(null); setMapeo({ ...mapeo, [c.k]: e.target.value === '' ? undefined : Number(e.target.value) }); }}>
                    <option value="">—</option>
                    {columnas.map((col, i) => <option key={i} value={i}>{col}</option>)}
                  </select>
                </Campo>
              ))}
            </div>
            <p className="text-xs text-gray-500">Las columnas sin asignar van como datos de contexto para la charla.</p>
            {ejemplo.length > 0 && (
              <div className="overflow-x-auto"><table className="min-w-full text-xs"><thead><tr>{columnas.map((c, i) => <th key={i} className="border-b p-1 text-left text-gray-500">{c}</th>)}</tr></thead>
                <tbody>{ejemplo.map((f, i) => <tr key={i}>{columnas.map((_, j) => <td key={j} className="border-b border-gray-100 p-1">{f[j]}</td>)}</tr>)}</tbody></table></div>
            )}
            <Boton disabled={ocupado || mapeo.telefono === undefined} onClick={revisar}>{ocupado ? 'Revisando…' : 'Ver resumen'}</Boton>
          </>
        )}
        {resumen && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Dato t="Filas" v={resumen.filas} />
              <Dato t="Teléfonos válidos" v={resumen.validos} />
              <Dato t="Duplicados (afuera)" v={resumen.duplicados} />
              <Dato t="Inválidos (afuera)" v={resumen.invalidos} />
              <Dato t="En Registro No Llame (afuera)" v={resumen.en_registro_no_llame} />
              <Dato t="Pidieron no llamar (afuera)" v={resumen.en_no_llamar} />
              <Dato t="Ya estaban en la campaña" v={resumen.ya_en_campania} />
              <Dato t="Se van a cargar" v={resumen.a_cargar} />
            </div>
            {invalidos.length > 0 && <details className="text-xs"><summary className="cursor-pointer text-gray-600">Ver inválidos</summary>{invalidos.map((x) => <div key={x.fila}>Fila {x.fila}: “{x.telefono}” ({x.motivo})</div>)}</details>}
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={propios} onChange={(e) => setPropios(e.target.checked)} />
              <span>Confirmo que son <b>leads propios</b> de mi negocio (personas que alguna vez me contactaron o me compraron) y que no es una base comprada. (Ley 25.326)</span></label>
            <Boton disabled={ocupado || !propios || !resumen.a_cargar} onClick={cargar}>{ocupado ? 'Cargando…' : `Cargar ${resumen.a_cargar} contactos`}</Boton>
          </div>
        )}
      </div>
    </Tarjeta>
  );
}
