/**
 * Panel → Estado del sistema: semáforo por área (Mercado Pago, cobranzas automáticas, ARCA,
 * WhatsApp de cada tenant, mails, backups y errores). Sin secretos: solo estados y fechas.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Aviso } from './ui';
import { fecha } from './formato';
import { pesos, dmy } from './cobranzasUtil';
import { ir } from './nav';

type Color = 'verde' | 'amarillo' | 'rojo' | 'gris';
type Area = { color: Color; resumen: string; notas?: string[] };
type Estado = {
  at: string; color: Color;
  mercadopago: Area & { habilitado: boolean; modo?: string | null; sandbox?: boolean; coincide?: boolean | null; url_aviso?: string | null;
    ultimo_webhook?: { at: string; status: number; tipo: string | null; resultado: string } | null;
    ultima_verificacion?: { at: string; ok: boolean; revisados: number; pagados: number; fallas: number } | null; proxima_verificacion?: string | null };
  cobranzas: Area & { automaticas: boolean; proxima_corrida: string | null; proximos_31_dias: { cobros: number; total: number; recargos: number; total_recargos: number } };
  arca: Area & { habilitado: boolean; ambiente: string; certificado: { vence: string; dias: number } | null };
  whatsapp: Area & { casa?: { tenant_id: number; estado: string | null; conectado: boolean; avisos: string; avisos_en_cola: number; cobranzas_whatsapp: boolean } | null; tenants: { tenant_id: number; slug: string; nombre: string; tipo_cuenta: string; plan: string; usa_bot: boolean; bot_propio: boolean; estado: string | null; alcanzable: boolean | null; telefono: string | null; ultima_actividad: string | null; color: Color }[] };
  mails: Area & { proveedor: string | null };
  backups: Area & { ultimo_ok?: { at: string; fecha: string; bases: number; kb: number; r2: boolean | null; r2_at?: string | null } | null; ultimo_intento?: { at: string; ok: boolean } };
  errores: Area & { abiertos: number; ultimas_24h: number };
};

const PUNTO: Record<Color, string> = { verde: 'bg-emerald-500', amarillo: 'bg-amber-400', rojo: 'bg-red-500', gris: 'bg-slate-300' };
const TEXTO: Record<Color, string> = { verde: 'Todo bien', amarillo: 'Para mirar', rojo: 'Hay algo roto', gris: 'Apagado' };

function Semaforo({ color, chico }: { color: Color; chico?: boolean }) {
  return <span role="img" aria-label={TEXTO[color]} title={TEXTO[color]} className={`inline-block shrink-0 rounded-full ${PUNTO[color]} ${chico ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'}`} />;
}

function AreaCard({ titulo, area, children }: { titulo: string; area: Area; children?: ReactNode }) {
  return (
    <Card titulo={<span className="flex items-center gap-2"><Semaforo color={area.color} />{titulo}</span>}>
      <p className="text-sm font-medium text-slate-800">{area.resumen}</p>
      {children && <div className="mt-2 space-y-1 text-sm text-slate-600">{children}</div>}
      {!!area.notas?.length && <ul className="mt-2 space-y-1 text-xs text-slate-500">{area.notas.map((n) => <li key={n}>· {n}</li>)}</ul>}
    </Card>
  );
}

const Fila = ({ k, v }: { k: string; v: ReactNode }) => <p className="flex flex-wrap justify-between gap-x-3"><span className="text-slate-500">{k}</span><span className="text-right">{v}</span></p>;

export default function Sistema() {
  const [d, setD] = useState<Estado | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const cargar = useCallback(() => {
    setCargando(true);
    sa.get('/sistema').then((r) => { setD(r.data); setError(''); }).catch((e) => setError(errorDe(e))).finally(() => setCargando(false));
  }, []);
  useEffect(cargar, [cargar]);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d) return <p className="text-sm text-slate-500">Revisando el sistema…</p>;
  const m = d.mercadopago;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900"><Semaforo color={d.color} /> Estado del sistema</h1>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>Revisado {fecha(d.at)}</span>
          <Button variante="secundario" disabled={cargando} onClick={cargar}>{cargando ? 'Revisando…' : 'Actualizar'}</Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <AreaCard titulo="Mercado Pago" area={m}>
          {m.habilitado && <>
            <Fila k="Credenciales" v={m.modo ? (m.modo === 'prueba' ? 'de prueba' : 'de producción') : '—'} />
            <Fila k="MP_SANDBOX" v={m.sandbox ? '1 (prueba)' : '0 (producción)'} />
            <Fila k="Último aviso (webhook)" v={m.ultimo_webhook ? `${fecha(m.ultimo_webhook.at)} · ${m.ultimo_webhook.status === 200 ? 'OK' : `rechazado (${m.ultimo_webhook.status})`}` : 'Todavía ninguno'} />
            <Fila k="Última verificación" v={m.ultima_verificacion ? `${fecha(m.ultima_verificacion.at)} · ${m.ultima_verificacion.revisados} cobro(s)${m.ultima_verificacion.pagados ? `, ${m.ultima_verificacion.pagados} pagado(s)` : ''}${m.ultima_verificacion.fallas ? `, ${m.ultima_verificacion.fallas} falla(s)` : ''}` : 'Todavía ninguna'} />
            <Fila k="Próxima verificación" v={fecha(m.proxima_verificacion)} />
          </>}
        </AreaCard>
        <AreaCard titulo="Cobranzas automáticas" area={d.cobranzas}>
          {d.cobranzas.automaticas && <Fila k="Próxima corrida" v={fecha(d.cobranzas.proxima_corrida)} />}
          <Fila k="Próximos 31 días" v={`${d.cobranzas.proximos_31_dias.cobros} cobro(s) por ${pesos(d.cobranzas.proximos_31_dias.total)}`} />
          {d.cobranzas.proximos_31_dias.recargos > 0 && <Fila k="Recargos por mora" v={`${d.cobranzas.proximos_31_dias.recargos} por ${pesos(d.cobranzas.proximos_31_dias.total_recargos)}`} />}
          <button type="button" className="text-xs text-blue-600 underline" onClick={() => ir('/cobranzas')}>Ver el simulacro en Cobranzas</button>
        </AreaCard>
        <AreaCard titulo="Factura electrónica (ARCA)" area={d.arca}>
          {d.arca.certificado && <Fila k="Certificado" v={`vence el ${dmy(d.arca.certificado.vence)} (${d.arca.certificado.dias} días)`} />}
        </AreaCard>
        <AreaCard titulo="Mails" area={d.mails} />
        <AreaCard titulo="Backups" area={d.backups}>
          {d.backups.ultimo_ok && <Fila k="Último backup OK" v={`${dmy(d.backups.ultimo_ok.fecha)} · ${d.backups.ultimo_ok.bases} bases · ${Math.round(d.backups.ultimo_ok.kb / 1024 * 10) / 10} MB${d.backups.ultimo_ok.r2 ? ' · copia en R2' : ''}`} />}
          {d.backups.ultimo_ok?.r2 && d.backups.ultimo_ok.r2_at && <Fila k="Copia en R2" v={fecha(d.backups.ultimo_ok.r2_at)} />}
          {d.backups.ultimo_intento && !d.backups.ultimo_intento.ok && <Fila k="Último intento" v={`${fecha(d.backups.ultimo_intento.at)} · falló`} />}
        </AreaCard>
        <AreaCard titulo="Errores" area={d.errores}>
          {d.errores.abiertos > 0 && <button type="button" className="text-xs text-blue-600 underline" onClick={() => ir('/errores')}>Ver los errores</button>}
        </AreaCard>
      </div>
      <Card titulo={<span className="flex items-center gap-2"><Semaforo color={d.whatsapp.color} />WhatsApp de cada cuenta</span>}>
        <p className="mb-3 text-sm font-medium text-slate-800">{d.whatsapp.resumen}</p>
        {d.whatsapp.casa && (
          <div className="mb-3 space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-slate-800"><Semaforo color={d.whatsapp.casa.conectado ? 'verde' : 'amarillo'} chico />Número de Sando Call: {d.whatsapp.casa.conectado ? 'conectado' : (d.whatsapp.casa.estado || 'sin conectar').replace('_', ' ')}</p>
            <Fila k="Avisos para vos" v={`${d.whatsapp.casa.avisos}${d.whatsapp.casa.avisos_en_cola ? ` · ${d.whatsapp.casa.avisos_en_cola} en espera` : ''}`} />
            <Fila k="Avisos de cobro por WhatsApp" v={d.whatsapp.casa.cobranzas_whatsapp ? 'activados' : 'apagados (COBRANZAS_WHATSAPP)'} />
            <button type="button" className="text-xs text-blue-600 underline" onClick={() => ir('/bot')}>Ir al Bot de WhatsApp</button>
          </div>
        )}
        {!!d.whatsapp.notas?.length && <ul className="mb-3 space-y-1 text-xs text-slate-500">{d.whatsapp.notas.map((n) => <li key={n}>· {n}</li>)}</ul>}
        <ul className="divide-y divide-slate-100">
          {d.whatsapp.tenants.map((t) => (
            <li key={t.tenant_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <button type="button" className="flex items-center gap-2 text-left" onClick={() => ir(`/t/${t.tenant_id}/whatsapp`)}>
                <Semaforo color={t.color} chico />
                <span className="font-medium text-slate-800">{t.nombre}</span>
                {t.tipo_cuenta !== 'cliente' && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{t.tipo_cuenta}</span>}
              </button>
              <span className="text-xs text-slate-500">
                {!t.usa_bot ? `Plan ${t.plan}: sin bot` : t.bot_propio ? 'Bot propio' : t.estado === 'conectado' ? `Conectado${t.telefono ? ` (${t.telefono})` : ''}` : t.alcanzable === false ? 'El bot no responde' : (t.estado || 'Sin conectar').replace('_', ' ')}
                {' · '}última actividad {t.ultima_actividad ? fecha(t.ultima_actividad) : 'nunca'}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
