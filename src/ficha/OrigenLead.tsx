/**
 * "De dónde vino": canal del lead y, si vino de un anuncio de Meta, la
 * publicación (imagen o video, título, texto, campaña, conjunto y anuncio)
 * más los UTM de los formularios web y el canal de marketing (Google Ads, Instagram...).
 * La imagen es la copia que guardó el CRM al recibir el lead (las de Meta vencen).
 */
import { useEffect, useState } from 'react';
import { ExternalLink, Megaphone, ImageOff } from 'lucide-react';
import { api } from '../api';
import type { Origen } from './origen';


const esUrl = (u?: string | null) => !!u && /^https?:\/\//i.test(u);

function Fila({ k, v }: { k: string; v?: string | null }) {
  if (!v) return null;
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-2 py-1 text-sm">
      <dt className="text-gray-500">{k}</dt>
      <dd className="min-w-0 break-words text-gray-900">{v}</dd>
    </div>
  );
}

function ImagenAnuncio({ leadId, video, linkVideo }: { leadId: number; video: boolean; linkVideo: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    let creada: string | null = null;
    api.get(`/leads/${leadId}/origen/imagen`, { responseType: 'blob' })
      .then((r) => { if (!vivo) return; creada = URL.createObjectURL(r.data as Blob); setUrl(creada); })
      .catch(() => { if (vivo) setFallo(true); });
    return () => { vivo = false; if (creada) URL.revokeObjectURL(creada); };
  }, [leadId]);
  if (fallo) {
    return <div className="flex h-40 items-center justify-center gap-2 rounded-lg bg-gray-100 text-sm text-gray-600"><ImageOff size={18} /> No se pudo cargar la imagen</div>;
  }
  if (!url) return <div className="h-40 animate-pulse rounded-lg bg-gray-100" role="status" aria-label="Cargando la imagen del anuncio" />;
  const img = <img src={url} alt="Imagen del anuncio" className="max-h-72 w-full rounded-lg bg-gray-50 object-contain" />;
  return (
    <div className="relative">
      {video && esUrl(linkVideo) ? <a href={linkVideo!} target="_blank" rel="noopener noreferrer" title="Ver el video del anuncio">{img}</a> : img}
      {video && <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-xs font-medium text-white">🎬 Video</span>}
    </div>
  );
}


export default function OrigenLead({ leadId, origen }: { leadId: number; origen: Origen }) {
  const o = origen;
  const utm = [o.utm_source, o.utm_medium, o.utm_campaign, o.utm_content, o.utm_term, o.fbclid, o.gclid, o.referrer, o.landing_url].some(Boolean);
  const video = o.media_type === 'video';
  return (
    <section aria-labelledby="titulo-origen" className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id="titulo-origen" className="flex items-center gap-2 font-semibold text-gray-800"><Megaphone size={18} /> De dónde vino</h3>
        <div className="flex flex-wrap gap-1.5">
          {o.canal_ref && (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800" title="Canal de marketing">
              Canal: {o.canal_ref_label || o.canal_ref}
            </span>
          )}
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800" title="Por dónde entró">{o.canal_label}</span>
        </div>
      </div>

      {o.tiene_anuncio ? (
        <div className="space-y-3">
          {o.imagen && <ImagenAnuncio leadId={leadId} video={video} linkVideo={o.media_url || o.source_url} />}
          {(o.titulo || o.texto) && (
            <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
              {o.titulo && <p className="font-semibold text-gray-900">{o.titulo}</p>}
              {o.texto && <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{o.texto}</p>}
            </div>
          )}
          <dl>
            <Fila k="Campaña" v={o.campaign_name || o.campaign_id} />
            <Fila k="Conjunto" v={o.adset_name || o.adset_id} />
            <Fila k="Anuncio" v={o.ad_name || (o.ad_id ? `#${o.ad_id}` : null)} />
            <Fila k="Formulario" v={o.form_name || o.form_id} />
          </dl>
          {esUrl(o.source_url) && (
            <a href={o.source_url!} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
              <ExternalLink size={14} /> Ver la publicación
            </a>
          )}
          {o.ejemplo && <p className="text-xs text-amber-700">Lead de ejemplo para la demo.</p>}
        </div>
      ) : (
        <p className="text-sm text-gray-600">Sin datos de anuncio.</p>
      )}

      {utm && (
        <div className="mt-4 border-t border-gray-100 pt-3">
          <h4 className="mb-1 text-sm font-medium text-gray-700">Seguimiento de la visita</h4>
          <dl>
            <Fila k="utm_source" v={o.utm_source} />
            <Fila k="utm_medium" v={o.utm_medium} />
            <Fila k="utm_campaign" v={o.utm_campaign} />
            <Fila k="utm_content" v={o.utm_content} />
            <Fila k="utm_term" v={o.utm_term} />
            <Fila k="fbclid" v={o.fbclid} />
            <Fila k="gclid" v={o.gclid} />
            <Fila k="Vino de" v={o.referrer} />
            <Fila k="Página" v={o.landing_url} />
          </dl>
        </div>
      )}
    </section>
  );
}
