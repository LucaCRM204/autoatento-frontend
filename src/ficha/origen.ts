/** Datos de origen del lead (GET /api/leads/:id/ficha -> origen). */
export type Origen = {
  canal: string;
  canal_label: string;
  /** Canal de marketing (google-ads, meta-ads, instagram...) y su etiqueta; null si no se sabe. */
  canal_ref: string | null;
  canal_ref_label: string | null;
  guardado: boolean;
  tiene_anuncio: boolean;
  imagen: boolean;
  ad_id: string | null; ad_name: string | null;
  adset_id: string | null; adset_name: string | null;
  campaign_id: string | null; campaign_name: string | null;
  form_id: string | null; form_name: string | null; leadgen_id: string | null; page_id: string | null;
  titulo: string | null; texto: string | null;
  media_type: string | null; media_url: string | null; thumbnail_url: string | null; source_url: string | null;
  ctwa_clid: string | null;
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; utm_content: string | null; utm_term: string | null;
  fbclid: string | null; gclid: string | null; landing_url: string | null; referrer: string | null;
  ejemplo: boolean;
  formulario: Record<string, unknown> | Array<{ name?: string; values?: unknown[] }> | null;
  recibido: string | null;
};

/** Lo que vino del formulario de Meta: [{name, values}] o { campo: valor }. */
/** Campos estándar de los formularios de Meta, en castellano (los propios del cliente quedan como vienen). */
const CAMPOS_META: Record<string, string> = {
  full_name: 'Nombre', first_name: 'Nombre', last_name: 'Apellido', phone_number: 'Teléfono', email: 'Email',
  city: 'Ciudad', state: 'Provincia', province: 'Provincia', country: 'País', zip_code: 'Código postal', post_code: 'Código postal',
  street_address: 'Dirección', company_name: 'Empresa', job_title: 'Puesto', date_of_birth: 'Fecha de nacimiento',
  gender: 'Género', whatsapp_number: 'WhatsApp', marital_status: 'Estado civil',
};
const nombreCampo = (k: string) => CAMPOS_META[k.toLowerCase()] || k.replace(/_/g, ' ');

export function camposFormulario(f: Origen['formulario']): Array<[string, string]> {
  if (!f) return [];
  if (Array.isArray(f)) {
    return f.filter((x) => x && x.name).map((x) => [nombreCampo(String(x.name)), (x.values || []).map(String).join(', ')]);
  }
  return Object.entries(f).map(([k, v]) => [nombreCampo(k), Array.isArray(v) ? v.map(String).join(', ') : String(v ?? '')]);
}
