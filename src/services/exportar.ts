/**
 * Exportar leads a Excel (.xlsx). Lo arma el backend (GET /api/leads/exportar)
 * con los permisos de cada rol y los mismos filtros del listado, así anda
 * igual con 50 o con 10.000 leads.
 */
import { api } from "../api";

export const ROLES_EXPORTAN = ["owner", "director", "gerente", "supervisor"];

export interface FiltrosExport {
  estado?: string;
  fuente?: string;
  /** Canal de marketing, o "sin" para los que no tienen. */
  canal?: string;
  etiqueta?: string;
  vendedor?: number | "sin";
  equipo?: number;
  q?: string;
  desde?: string; // AAAA-MM-DD
  hasta?: string;
  fecha_tipo?: "created" | "status_change";
  para_atender?: 1;
}

/** Primer y último día de un mes (AAAA, MM) como AAAA-MM-DD. */
export function rangoDelMes(anio: string | number, mes: string | number): { desde: string; hasta: string } {
  const y = Number(anio);
  const m = Number(mes);
  const ultimo = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, "0");
  return { desde: `${y}-${mm}-01`, hasta: `${y}-${mm}-${String(ultimo).padStart(2, "0")}` };
}

async function mensajeDeBlob(e: unknown): Promise<string> {
  const data = (e as { response?: { data?: unknown } })?.response?.data;
  if (data instanceof Blob) {
    try {
      const j = JSON.parse(await data.text());
      if (j?.error) return String(j.error);
    } catch {
      /* no era JSON */
    }
  }
  if ((e as { code?: string })?.code === "ECONNABORTED") return "La exportación tardó demasiado. Filtrá por fecha y probá de nuevo.";
  return "No se pudo exportar. Probá de nuevo en un momento.";
}

/** Descarga el Excel. Devuelve cuántos leads tiene; si falla tira Error con un mensaje claro. */
export async function exportarLeadsExcel(filtros: FiltrosExport): Promise<number> {
  const params = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v !== undefined && v !== "" && v !== null));
  let r;
  try {
    r = await api.get("/leads/exportar", { params, responseType: "blob", timeout: 180000 });
  } catch (e) {
    throw new Error(await mensajeDeBlob(e));
  }
  const total = Number(r.headers["x-total-leads"] || 0);
  const nombre = /filename="([^"]+)"/.exec(String(r.headers["content-disposition"] || ""))?.[1] || "leads.xlsx";
  const url = URL.createObjectURL(r.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return total;
}
