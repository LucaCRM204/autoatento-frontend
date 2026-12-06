/**
 * Conectar Meta (formularios de Lead Ads) de un tenant.
 * Page ID + token de la página (se guarda cifrado) + bandera para prenderlo.
 * "Probar conexión" pregunta a Meta el nombre de la página y si está suscripta.
 * Los pasos para crear la app de Meta están en META-SETUP.md del backend.
 */
import { useState } from 'react';
import { sa, errorDe, type Tenant } from './api';
import { Button, Card, Field, Input, Aviso } from './ui';
import { toast } from './formato';
import { API_BASE } from '../tenant/store';

type Meta = { activo?: boolean; page_id?: string; page_name?: string; conectado_at?: string };

export default function ConectarMeta({ t, onCambio }: { t: Tenant; onCambio: (t: Tenant) => void }) {
  const meta = (t.config.meta || {}) as Meta;
  const tieneToken = !!t.secretos.meta_page_token;
  const [pageId, setPageId] = useState(meta.page_id || '');
  const [token, setToken] = useState('');
  const [prueba, setPrueba] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const probar = async () => {
    setOcupado(true);
    setPrueba(null);
    try {
      const r = await sa.post(`/tenants/${t.id}/meta/probar`, { page_id: pageId.trim(), page_token: token.trim() || undefined });
      const s = r.data.suscripta;
      setPrueba({ ok: true, texto: `Conexión OK con la página "${r.data.page_name}".${s === true ? ' Ya está suscripta a los formularios.' : s === false ? ' Todavía no está suscripta: se suscribe al activar.' : ''}` });
    } catch (e) {
      setPrueba({ ok: false, texto: errorDe(e) });
    } finally {
      setOcupado(false);
    }
  };

  const guardar = async (activo: boolean) => {
    setOcupado(true);
    try {
      const r = await sa.put(`/tenants/${t.id}/meta`, { page_id: pageId.trim(), page_token: token.trim() || undefined, activo });
      setToken('');
      onCambio(r.data.tenant);
      toast(activo ? 'Meta conectado: los formularios entran como leads' : 'Guardado (formularios apagados)');
    } catch (e) {
      toast(errorDe(e), 'error');
    } finally {
      setOcupado(false);
    }
  };

  const webhook = `${API_BASE}/meta/leadgen`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card titulo="Conectar Meta" accion={meta.activo
        ? <span className="text-xs font-medium text-emerald-700">activo{meta.page_name ? ` · ${meta.page_name}` : ''}</span>
        : <span className="text-xs text-slate-500">apagado</span>}>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Los formularios de Meta (Lead Ads) de esta página entran solos como leads, con la campaña, el conjunto, el anuncio y la imagen del anuncio.</p>
          <Field label="Page ID" ayuda="Número de la página de Facebook (Configuración de la página > Información)">
            <Input inputMode="numeric" value={pageId} onChange={(e) => setPageId(e.target.value.replace(/[^\d]/g, ''))} placeholder="Ej: 104567890123456" />
          </Field>
          <Field label="Token de la página" ayuda={tieneToken ? 'Ya hay uno guardado (cifrado). Completalo solo para cambiarlo.' : 'Token de acceso de la página con leads_retrieval y ads_read. Se guarda cifrado.'}>
            <Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={tieneToken ? '•••••••• (guardado)' : 'EAAG…'} />
          </Field>
          {prueba && <Aviso tipo={prueba.ok ? 'ok' : 'error'}>{prueba.texto}</Aviso>}
          <div className="flex flex-wrap gap-2">
            <Button variante="secundario" disabled={ocupado || !pageId || (!token && !tieneToken)} onClick={probar}>Probar conexión</Button>
            {meta.activo ? (
              <>
                <Button disabled={ocupado || !pageId} onClick={() => guardar(true)}>Guardar</Button>
                <Button variante="peligro" disabled={ocupado} onClick={() => guardar(false)}>Apagar formularios</Button>
              </>
            ) : (
              <Button disabled={ocupado || !pageId || (!token && !tieneToken)} onClick={() => guardar(true)}>Guardar y activar</Button>
            )}
          </div>
        </div>
      </Card>
      <Card titulo="Datos para la app de Meta">
        <dl className="space-y-2 text-sm">
          <div><dt className="text-slate-500">URL del webhook (Callback URL)</dt><dd className="break-all font-mono text-slate-900">{webhook}</dd></div>
          <div><dt className="text-slate-500">Campo a suscribir</dt><dd className="font-mono text-slate-900">leadgen</dd></div>
          <div><dt className="text-slate-500">Verify token y App secret</dt><dd className="text-slate-900">Variables META_VERIFY_TOKEN y META_APP_SECRET del backend (son de la app, iguales para todos los clientes).</dd></div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">Pasos completos: META-SETUP.md en el repo del backend.</p>
      </Card>
    </div>
  );
}
