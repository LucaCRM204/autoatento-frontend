/**
 * Panel superadmin → Sando Call · Llamadas con IA.
 *  - Vista global (/superadmin/llamador): proveedor configurado o no, tarifas, minutos, gasto y costo real por minuto de cada cuenta.
 *  - Pestaña del tenant (TenantLlamador): alta del producto, números salientes, voces, tope mensual, modo prueba,
 *    números de prueba, consumo, campañas, llamadas (con grabación) y llamada de prueba.
 * Las claves del proveedor son variables de entorno de Railway: acá solo se ve si están cargadas, nunca el valor.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe, type Tenant } from './api';
import { Button, Card, Field, Input, Select, Aviso } from './ui';
import { fecha, lista, toast, usd } from './formato';
import { ir } from './nav';

type Proveedor = { nombre: string; titulo: string; configurado: boolean; faltantes: string[] };
type Consumo = { mes?: string; llamadas: number; atendidas: number; minutos: number; costo_usd: number; costo_real_usd: number; usd_por_minuto_real?: number | null; corte_at: string | null };
type Global = {
  mes: string; proveedores: Proveedor[]; tarifas: { telefonia: number; plataforma: number };
  cuentas: Array<{ id: number; slug: string; nombre: string; activo: boolean; modo_prueba: boolean; tope_usd_mes: number; consumo: Consumo | null }>;
  totales: { minutos: number; costo_usd: number; llamadas: number; usd_por_minuto: number | null }; usd_por_minuto_real: number | null;
  variables: Array<{ nombre: string; cargada: boolean }>;
};
type Config = { proveedor: string; numeros_salientes: string[]; voces: Array<{ id: string; nombre: string }>; tope_usd_mes: number; modo_prueba: boolean; numeros_prueba: string[]; max_simultaneas: number };
type DetalleT = {
  activo: boolean; config: Config; consumo: Consumo; proveedores: Proveedor[]; tablas: boolean;
  numeros_salientes: Array<{ numero: string; formato: string }>; numeros_prueba: Array<{ numero: string; formato: string }>;
  campanias: Array<{ id: number; nombre: string; estado: string; pausa_motivo: string | null; objetivo: string; created_at: string }>;
  llamadas: Array<{ id: number; campania_id: number; telefono_formato: string; estado: string; resultado: string | null; duracion_seg: number | null; costo_usd: number | null; costo_real: number; tiene_grabacion: number | boolean; es_prueba: number | boolean; created_at: string; resumen: string | null }>;
  registro: { vigente: boolean; motivo: string | null; fecha_descarga?: string; numeros?: number } | null;
};

const VARS_AYUDA: Record<string, string> = {
  RETELL_API_KEY: 'Clave de Retell AI (obligatoria para llamar)',
  LLAMADOR_PUBLIC_URL: 'URL pública del API para los webhooks (opcional: por defecto la de Railway)',
  LLAMADOR_TELEFONIA_USD_MIN: 'Costo de telefonía por minuto (por defecto 0,3488: Twilio SIP a celulares de Argentina)',
  LLAMADOR_PLATAFORMA_USD_MIN: 'Costo estimado de plataforma por minuto si el proveedor no lo informa (por defecto 0,08)',
  LLAMADOR_LLM_MODELO: 'Modelo del agente en Retell (por defecto gpt-4.1-mini)',
  LLAMADOR_VOZ_DEFAULT: 'Voz por defecto si la cuenta no tiene voces (por defecto 11labs-Adrian)',
  LLAMADOR_IDIOMA: 'Idioma del reconocimiento de voz (por defecto es-419)',
};

export function LlamadorGlobal() {
  const [d, setD] = useState<Global | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { sa.get('/llamador').then((r) => setD(r.data)).catch((e) => setError(errorDe(e))); }, []);
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Sando Call · Llamadas con IA</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card titulo="Proveedor y variables">
          <div className="space-y-2 text-sm">
            {d.proveedores.map((p) => (
              <Aviso key={p.nombre} tipo={p.configurado ? 'ok' : 'error'}>{p.titulo}: {p.configurado ? 'configurado' : `falta cargar ${p.faltantes.join(', ')} en Railway`}</Aviso>
            ))}
            <ul className="space-y-1">
              {d.variables.map((v) => <li key={v.nombre}><span className={v.cargada ? 'text-emerald-700' : 'text-slate-400'}>{v.cargada ? '●' : '○'}</span> <code>{v.nombre}</code> <span className="text-slate-500">— {VARS_AYUDA[v.nombre]}</span></li>)}
            </ul>
          </div>
        </Card>
        <Card titulo={`Costos de ${d.mes}`}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><div className="text-slate-500">Minutos</div><div className="text-2xl font-bold">{d.totales.minutos.toLocaleString('es-AR')}</div></div>
            <div><div className="text-slate-500">Llamadas</div><div className="text-2xl font-bold">{d.totales.llamadas.toLocaleString('es-AR')}</div></div>
            <div><div className="text-slate-500">Gasto</div><div className="text-2xl font-bold">{usd(d.totales.costo_usd)}</div></div>
            <div><div className="text-slate-500">Costo real por minuto</div><div className="text-2xl font-bold">{d.usd_por_minuto_real != null ? usd(d.usd_por_minuto_real, 4) : '—'}</div>
              <div className="text-xs text-slate-500">promedio {d.totales.usd_por_minuto != null ? usd(d.totales.usd_por_minuto, 4) : '—'} · telefonía {usd(d.tarifas.telefonia, 4)}/min</div></div>
          </div>
        </Card>
      </div>
      <Card titulo="Cuentas">
        {!d.cuentas.length ? <p className="text-sm text-slate-500">Ninguna cuenta tiene Llamadas con IA. Se da de alta desde el tenant → pestaña Llamadas con IA.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Cuenta</th><th>Estado</th><th>Llamadas</th><th>Minutos</th><th>Gasto</th><th>Tope</th><th>US$/min real</th></tr></thead>
              <tbody>
                {d.cuentas.map((c) => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-slate-50 cursor-pointer" onClick={() => ir(`/t/${c.id}/llamador`)}>
                    <td className="py-2">{c.nombre} <span className="text-slate-400">{c.slug}</span></td>
                    <td>{c.activo ? (c.modo_prueba ? 'Modo prueba' : 'Activo') : 'Apagado'}{c.consumo?.corte_at ? ' · cortado por tope' : ''}</td>
                    <td>{c.consumo?.llamadas ?? 0}</td><td>{c.consumo?.minutos ?? 0}</td><td>{usd(c.consumo?.costo_usd ?? 0)}</td><td>{c.tope_usd_mes ? usd(c.tope_usd_mes) : 'sin tope'}</td>
                    <td>{c.consumo?.usd_por_minuto_real != null ? usd(c.consumo.usd_por_minuto_real, 4) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function TenantLlamador({ t }: { t: Tenant }) {
  const [d, setD] = useState<DetalleT | null>(null);
  const [error, setError] = useState('');
  const [f, setF] = useState({ salientes: '', prueba: '', voces: '', tope: '', max: '3', modo_prueba: true });
  const [guardando, setGuardando] = useState(false);
  const [audio, setAudio] = useState<{ id: number; url: string } | null>(null);
  const [prueba, setPrueba] = useState({ campania: '', numero: '' });

  const cargar = useCallback(() => {
    sa.get(`/tenants/${t.id}/llamador`).then((r) => {
      const x: DetalleT = r.data;
      setD(x); setError('');
      setF({
        salientes: x.config.numeros_salientes.join('\n'), prueba: x.config.numeros_prueba.join('\n'),
        voces: x.config.voces.map((v) => (v.nombre && v.nombre !== v.id ? `${v.id} | ${v.nombre}` : v.id)).join('\n'),
        tope: String(x.config.tope_usd_mes || ''), max: String(x.config.max_simultaneas), modo_prueba: x.config.modo_prueba,
      });
    }).catch((e) => setError(errorDe(e)));
  }, [t.id]);
  useEffect(cargar, [cargar]);
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio.url); }, [audio]);

  async function guardar(extra: Record<string, unknown> = {}) {
    setGuardando(true);
    try {
      const r = await sa.put(`/tenants/${t.id}/llamador`, {
        numeros_salientes: lista(f.salientes), numeros_prueba: lista(f.prueba), tope_usd_mes: Number(f.tope || 0), max_simultaneas: Number(f.max || 3), modo_prueba: f.modo_prueba,
        voces: f.voces.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [id, nombre] = l.split('|').map((x) => x.trim()); return { id, nombre: nombre || id }; }),
        ...extra,
      });
      toast(r.data.aviso || 'Guardado', r.data.aviso ? 'error' : 'ok');
      cargar();
    } catch (e) { toast(errorDe(e), 'error'); } finally { setGuardando(false); }
  }

  async function escuchar(id: number) {
    try {
      const r = await sa.get(`/tenants/${t.id}/llamador/llamadas/${id}/grabacion`, { responseType: 'blob' });
      setAudio({ id, url: URL.createObjectURL(r.data as Blob) });
    } catch (e) { toast(errorDe(e), 'error'); }
  }

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;
  const prov = d.proveedores.find((p) => p.nombre === d.config.proveedor);
  return (
    <div className="space-y-5">
      <Card titulo="Sando Call · Llamadas con IA" accion={<Button variante={d.activo ? 'peligro' : 'primario'} disabled={guardando} onClick={() => guardar({ activo: !d.activo })}>{d.activo ? 'Apagar' : 'Dar de alta'}</Button>}>
        <div className="space-y-2 text-sm">
          <p>{d.activo ? 'La cuenta tiene Llamadas con IA (lo ven el dueño, admin y gerentes en el CRM).' : 'La cuenta no tiene Llamadas con IA.'}</p>
          {prov && !prov.configurado && <Aviso tipo="error">{prov.titulo} no está configurado: falta {prov.faltantes.join(', ')} en Railway. Se puede usar el Simulador, pero no se disca.</Aviso>}
          {d.activo && !d.tablas && <Aviso tipo="error">Falta aplicar la migración 017_llamador en la base de esta cuenta (Base y migraciones).</Aviso>}
          {d.registro && !d.registro.vigente && <Aviso>Registro No Llame: {d.registro.motivo}</Aviso>}
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card titulo="Configuración">
          <div className="space-y-3">
            <Field label="Números salientes (caller ID), uno por línea" ayuda="Números argentinos comprados en Twilio e importados en Retell (ej.: +54 11 5555-0000)."><textarea className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono h-20" value={f.salientes} onChange={(e) => setF({ ...f, salientes: e.target.value })} /></Field>
            <Field label="Voces, una por línea: id | nombre" ayuda="voice_id de Retell (ej.: 11labs-… de una voz rioplatense) y cómo se muestra al cliente."><textarea className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono h-20" value={f.voces} onChange={(e) => setF({ ...f, voces: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tope de gasto mensual (US$)" ayuda="Sin tope no se llama. Al llegar, se cortan las campañas."><Input type="number" min={0} step="1" value={f.tope} onChange={(e) => setF({ ...f, tope: e.target.value })} /></Field>
              <Field label="Llamadas simultáneas máx."><Input type="number" min={1} max={20} value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.modo_prueba} onChange={(e) => setF({ ...f, modo_prueba: e.target.checked })} /> Modo prueba: solo se llama a los números de prueba</label>
            <Field label="Números de prueba, uno por línea" ayuda="Los únicos a los que se llama en modo prueba (y desde la llamada de prueba)."><textarea className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono h-16" value={f.prueba} onChange={(e) => setF({ ...f, prueba: e.target.value })} /></Field>
            <Button disabled={guardando} onClick={() => guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</Button>
          </div>
        </Card>
        <Card titulo={`Consumo de ${d.consumo.mes}`}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><div className="text-slate-500">Llamadas / atendidas</div><div className="text-xl font-bold">{d.consumo.llamadas} / {d.consumo.atendidas}</div></div>
            <div><div className="text-slate-500">Minutos</div><div className="text-xl font-bold">{d.consumo.minutos}</div></div>
            <div><div className="text-slate-500">Gasto</div><div className="text-xl font-bold">{usd(d.consumo.costo_usd)}</div><div className="text-xs text-slate-500">tope {d.config.tope_usd_mes ? usd(d.config.tope_usd_mes) : 'sin cargar'}</div></div>
            <div><div className="text-slate-500">Costo real informado</div><div className="text-xl font-bold">{usd(d.consumo.costo_real_usd, 4)}</div></div>
          </div>
          {d.consumo.corte_at && <div className="mt-3"><Aviso tipo="error">Cortado por tope el {fecha(d.consumo.corte_at)}. Subí el tope para reanudar.</Aviso></div>}
          {d.activo && d.numeros_prueba.length > 0 && d.campanias.length > 0 && (
            <div className="mt-4 space-y-2 border-t pt-3">
              <p className="text-sm font-medium">Llamada de prueba (real)</p>
              <div className="flex flex-wrap gap-2">
                <Select value={prueba.campania} onChange={(e) => setPrueba({ ...prueba, campania: e.target.value })}><option value="">Campaña…</option>{d.campanias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</Select>
                <Select value={prueba.numero} onChange={(e) => setPrueba({ ...prueba, numero: e.target.value })}><option value="">Número…</option>{d.numeros_prueba.map((n) => <option key={n.numero} value={n.numero}>{n.formato}</option>)}</Select>
                <Button disabled={!prueba.campania || !prueba.numero} onClick={async () => { try { await sa.post(`/tenants/${t.id}/llamador/prueba`, { campania_id: Number(prueba.campania), numero: prueba.numero }); toast('Llamando…'); setTimeout(cargar, 3000); } catch (e) { toast(errorDe(e), 'error'); } }}>Llamar</Button>
              </div>
            </div>
          )}
        </Card>
      </div>
      {d.activo && (
        <Card titulo="Últimas llamadas">
          {!d.llamadas.length ? <p className="text-sm text-slate-500">Todavía no hay llamadas.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Fecha</th><th>Número</th><th>Resultado</th><th>Duración</th><th>Costo</th><th></th></tr></thead>
                <tbody>
                  {d.llamadas.map((l) => (
                    <tr key={l.id} className="border-b last:border-0 align-top">
                      <td className="py-2">{fecha(l.created_at)}{l.es_prueba ? ' · prueba' : ''}</td><td>{l.telefono_formato}</td>
                      <td>{l.resultado || l.estado}{l.resumen && <div className="text-xs text-slate-500 max-w-md">{l.resumen}</div>}</td>
                      <td>{l.duracion_seg ? `${Math.floor(l.duracion_seg / 60)}:${String(l.duracion_seg % 60).padStart(2, '0')}` : '—'}</td>
                      <td>{l.costo_usd != null ? usd(l.costo_usd, 4) : '—'}{l.costo_real ? '' : l.costo_usd != null ? ' (est.)' : ''}</td>
                      <td>{l.tiene_grabacion ? (audio?.id === l.id ? <audio controls src={audio.url} className="w-56" /> : <Button variante="secundario" onClick={() => escuchar(l.id)}>▶</Button>) : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
