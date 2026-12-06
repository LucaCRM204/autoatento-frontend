/**
 * Teléfono → formato internacional para wa.me (solo dígitos).
 * Argentina (54): saca el 0 de larga distancia y el 15 de celular y agrega
 * el 9 que pide WhatsApp: "011 15-5555-0001" → "5491155550001".
 * Otros países: saca el 0 inicial y antepone el prefijo si no lo tiene.
 */
import { getTenant } from "../tenant/store";

export function telefonoInternacional(tel: string, prefijo?: string): string {
  const pais = String(prefijo || getTenant()?.config?.prefijo_telefonico || "54").replace(/\D/g, "") || "54";
  let d = String(tel || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith(pais) && d.length > 10) {
    if (pais === "54" && !d.startsWith("549")) return `549${d.slice(2)}`;
    return d;
  }
  if (d.startsWith("0")) d = d.slice(1);
  if (pais === "54") {
    // Área (2 a 4 dígitos) + 15 + número: el 15 sobra
    if (d.length === 12) {
      for (const area of [2, 3, 4]) {
        if (d.slice(area, area + 2) === "15") { d = d.slice(0, area) + d.slice(area + 2); break; }
      }
    }
    return d.length === 10 ? `549${d}` : `54${d}`;
  }
  return `${pais}${d}`;
}

/** Link de WhatsApp (abre la app en el celular y WhatsApp Web en la compu). */
export function linkWhatsApp(tel: string, texto?: string): string {
  const n = telefonoInternacional(tel);
  return `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}
