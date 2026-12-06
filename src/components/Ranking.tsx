/**
 * Ranking de vendedores (GET /api/ranking). Los totales los calcula el
 * servidor, así el vendedor ve a sus compañeros aunque no reciba sus leads.
 */
import { useEffect, useState } from "react";
import { api } from "../api";
import { mensajeDeError } from "../ui/avisos";
import { v as voc } from "../tenant/crm";

type Fila = { id: number; nombre: string; equipo: string | null; ventas: number; leads: number; puesto: number; conversion: number };

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MEDALLA = ["bg-yellow-500", "bg-gray-400", "bg-orange-600"];

export default function Ranking({ miId, anios }: { miId?: number; anios: string[] }) {
  const hoy = new Date();
  const [mes, setMes] = useState(String(hoy.getMonth() + 1).padStart(2, "0"));
  const [anio, setAnio] = useState(String(hoy.getFullYear()));
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    api
      .get("/ranking", { params: mes ? { mes: `${anio}-${mes}` } : {} })
      .then((r) => { if (vivo) { setFilas(r.data.ranking || []); setError(""); } })
      .catch((e) => { if (vivo) setError(mensajeDeError(e, "No se pudo cargar el ranking.")); })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [mes, anio, intento]);

  const ventas = voc("ventas").toLowerCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Ranking</h2>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Mes" value={mes} onChange={(e) => setMes(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg bg-white">
            <option value="">Histórico</option>
            {MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}
          </select>
          {mes && (
            <select aria-label="Año" value={anio} onChange={(e) => setAnio(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg bg-white">
              {anios.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          )}
        </div>
      </div>

      <div className={`bg-white rounded-xl shadow-lg p-4 sm:p-6 ${cargando ? "opacity-60" : ""}`}>
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            <span>{error}</span>
            <button onClick={() => setIntento((n) => n + 1)} className="rounded border border-red-300 px-3 py-1 hover:bg-red-100">Reintentar</button>
          </div>
        )}
        {!error && filas === null && <p className="py-8 text-center text-gray-500">Cargando ranking…</p>}
        {!error && filas !== null && filas.length === 0 && (
          <p className="py-8 text-center text-gray-500">
            Todavía no hay vendedores en el ranking. Cuando cargues vendedores en Usuarios y empiecen a recibir leads, aparecen acá.
          </p>
        )}
        {!error && filas && filas.length > 0 && (
          <ol className="space-y-3">
            {filas.map((f) => (
              <li key={f.id} className={`flex items-center justify-between gap-3 p-3 sm:p-4 border rounded-lg ${f.id === miId ? "border-blue-400 bg-blue-50" : "border-gray-200"}`}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${MEDALLA[f.puesto - 1] || "bg-gray-300"}`}>{f.puesto}</span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">{f.nombre}{f.id === miId ? " (vos)" : ""}</p>
                    {f.equipo && <p className="truncate text-xs text-gray-500">Equipo de {f.equipo}</p>}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-bold text-green-600">{f.ventas} {ventas}</p>
                  <p className="text-xs text-gray-500">{f.leads} leads · {f.conversion}%</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
