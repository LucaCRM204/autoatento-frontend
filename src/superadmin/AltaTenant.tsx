/** Alta de tenant: schema nuevo (con owner) o base existente (con o sin migrar). */
import { useState, type FormEvent } from 'react';
import { sa, errorDe, MODULOS, PRODUCTOS, problemaSlug, useConfigPanel } from './api';
import { Button, Card, Field, Input, Select, Aviso } from './ui';
import { lista, toast } from './formato';
import { ir } from './nav';
import { mostrarLinkCopiable, AYUDA_INVITACION } from '../components/mostrarLink';

const aSlug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

const ZONAS = [
  'America/Argentina/Buenos_Aires', 'America/Argentina/Cordoba', 'America/Argentina/Mendoza',
  'America/Montevideo', 'America/Santiago', 'America/Asuncion', 'America/Sao_Paulo', 'America/Mexico_City',
];

/** Planes de la landing (precios editables en IA → Planes). Los viejos quedan para tenants existentes. */
export const PLANES_VENTA = [
  ['bot', 'Bot · $120.000/mes'], ['crm', 'CRM · $160.000/mes'], ['pack', 'Pack (Bot + CRM) · $220.000/mes'],
  ['atx_solo', 'Atiendex Solo (1 profesional)'], ['atx_equipo', 'Atiendex Equipo (hasta 5)'], ['atx_centro', 'Atiendex Centro (hasta 15)'],
  ['esencial', 'Esencial (anterior)'], ['pro', 'Pro (anterior)'], ['arm', 'A medida'],
] as const;

/** Módulos de una cuenta Atiendex (agenda + bot recepcionista, sin embudo de ventas). */
const MODULOS_ATIENDEX: Record<string, boolean> = {
  agenda: true, crm_ventas: false, whatsapp_bot: true, chat_whatsapp: true,
  agente_ia: false, presupuestos: false, metas: false, ranking: false, analytics: false, asignar_tareas: false,
};

export default function AltaTenant({ onCreado }: { onCreado: (id: number) => void }) {
  const [modo, setModo] = useState<'nuevo' | 'existente'>('nuevo');
  const [nombre, setNombre] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTocado, setSlugTocado] = useState(false);
  const [producto, setProducto] = useState<'crm' | 'bot' | 'pack' | 'atiendex'>('pack');
  const [plan, setPlan] = useState('pack');
  const [rubroAgenda, setRubroAgenda] = useState('');
  const [pruebaGratis, setPruebaGratis] = useState(true);
  const [pruebaDias, setPruebaDias] = useState('');
  const atiendex = producto === 'atiendex';
  const [rubro, setRubro] = useState('');
  const [dominios, setDominios] = useState('');
  const [color, setColor] = useState('#ff4f00');
  const [logo, setLogo] = useState('');
  const [marcas, setMarcas] = useState('');
  const [timezone, setTimezone] = useState(ZONAS[0]);
  const [waBotUrl, setWaBotUrl] = useState('');
  const [modulos, setModulos] = useState<Record<string, boolean>>(
    Object.fromEntries(MODULOS.map((m) => [m.key, m.key !== 'agenda'])));
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerNombre, setOwnerNombre] = useState('');
  const [ownerPass, setOwnerPass] = useState('');
  const [invitarOwner, setInvitarOwner] = useState(true);
  const [dbUrl, setDbUrl] = useState('');
  const [migrar, setMigrar] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const cfg = useConfigPanel();
  const errorSlug = problemaSlug(slug, cfg?.slugs_reservados);

  /** Al elegir rubro se proponen sus módulos (ej. presupuestos y marcas solo en concesionarias). */
  const elegirRubro = (r: string) => {
    setRubro(r);
    const sugeridos = cfg?.modulos_por_rubro?.[r];
    if (sugeridos) setModulos((m) => ({ ...m, ...sugeridos }));
  };

  /** El plan prende o apaga el bot (CRM solo no lleva bot de WhatsApp). */
  const elegirPlan = (p: string) => {
    setPlan(p);
    if (p === 'crm') setModulos((m) => ({ ...m, whatsapp_bot: false }));
    if (p === 'bot' || p === 'pack') setModulos((m) => ({ ...m, whatsapp_bot: true, chat_whatsapp: true }));
  };

  /** Producto: Atiendex trae sus planes, sus módulos y el rojo de la marca. */
  const elegirProducto = (pr: typeof producto) => {
    setProducto(pr);
    if (pr === 'atiendex') {
      setPlan('atx_solo');
      setModulos((m) => ({ ...m, ...MODULOS_ATIENDEX }));
      setColor('#E63946');
    } else {
      setPlan(pr);
      setModulos((m) => ({ ...m, agenda: false, crm_ventas: true, ...(pr === 'crm' ? { whatsapp_bot: false } : { whatsapp_bot: true, chat_whatsapp: true }) }));
      if (color === '#E63946') setColor('#ff4f00');
    }
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (errorSlug) return setError(`Slug: ${errorSlug}`);
    if (!atiendex && !rubro) return setError('Elegí el rubro del cliente');
    if (atiendex && !rubroAgenda) return setError('Elegí el rubro del negocio (barbería, consultorio...)');
    const listaMarcas = lista(marcas).map((m) => m.toLowerCase());
    const body: Record<string, unknown> = {
      slug, nombre, plan, producto, rubro: atiendex ? (rubro || cfg?.rubro_default || 'servicios') : rubro,
      ...(atiendex ? { rubro_agenda: rubroAgenda } : {}),
      prueba_gratis: pruebaGratis, ...(pruebaGratis && pruebaDias ? { prueba_dias: Number(pruebaDias) } : {}),
      dominios: lista(dominios),
      branding: { nombre, color_primario: color, ...(logo ? { logo_url: logo } : {}) },
      modulos,
      config: {
        timezone, pais: 'Argentina', prefijo_telefonico: '54', moneda: 'ARS',
        ...(listaMarcas.length ? { marcas: listaMarcas, marca_default: listaMarcas[0] } : {}),
        ...(waBotUrl ? { wa_bot_url: waBotUrl } : {}),
      },
    };
    const owner = invitarOwner
      ? { email: ownerEmail, name: ownerNombre || 'Owner', invitar: true }
      : { email: ownerEmail, password: ownerPass, name: ownerNombre || 'Owner' };
    if (modo === 'nuevo') {
      body.owner = owner;
    } else {
      body.db_url = dbUrl;
      body.migrar = migrar;
      if (ownerEmail) body.owner = owner;
    }
    setEnviando(true);
    try {
      const r = await sa.post('/tenants', body);
      const mig = r.data.migraciones?.omitidas ? 'migraciones pendientes' : `${r.data.migraciones?.aplicadas?.length || 0} migraciones aplicadas`;
      const inv = r.data.invitacion;
      const pg = r.data.prueba_gratis ? ` · prueba gratis hasta ${r.data.prueba_gratis.hasta}` : '';
      const txtInv = !inv ? '' : inv.enviada ? ` · invitación enviada a ${ownerEmail}` : inv.link ? ' · el email no salió: copiá el link de invitación' : ' · la invitación NO se pudo mandar: reenviala desde Acciones';
      toast(`Tenant "${r.data.slug}" creado · ${mig}${pg}${txtInv}`);
      if (inv && !inv.enviada && inv.link) {
        mostrarLinkCopiable({ titulo: `Invitación para ${ownerEmail}`, mensaje: 'El email no salió (todavía no hay envío de emails configurado). Pasale este link al dueño para que elija su contraseña:', link: inv.link, ayuda: AYUDA_INVITACION });
      }
      onCreado(r.data.id);
    } catch (err) {
      setError(errorDe(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => ir('')} className="text-slate-500 hover:text-slate-900">←</button>
        <h1 className="text-2xl font-bold text-slate-900">Nuevo tenant</h1>
      </div>

      <div className="grid grid-cols-2 gap-2 bg-slate-200 p-1 rounded-xl">
        {([['nuevo', 'Base nueva', 'Crea crm_<slug>, migra y crea el owner'], ['existente', 'Base existente', 'Apunta a una base que ya tiene datos']] as const).map(([k, t, d]) => (
          <button key={k} type="button" onClick={() => setModo(k)}
            className={`rounded-lg px-3 py-2 text-left ${modo === k ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
            <div className="text-sm font-semibold">{t}</div>
            <div className="text-xs text-slate-500 hidden sm:block">{d}</div>
          </button>
        ))}
      </div>

      <Card titulo="Producto">
        <div className="grid gap-2 sm:grid-cols-4">
          {(['pack', 'crm', 'bot', 'atiendex'] as const).map((k) => (
            <button key={k} type="button" onClick={() => elegirProducto(k)} aria-pressed={producto === k}
              className={`text-left rounded-lg border px-3 py-2 ${producto === k ? (k === 'atiendex' ? 'border-red-500 bg-red-50 ring-1 ring-red-500' : 'border-orange-500 bg-orange-50 ring-1 ring-orange-500') : 'border-slate-200 hover:bg-slate-50'}`}>
              <div className="text-sm font-semibold text-slate-900">{PRODUCTOS[k]}</div>
              <div className="text-xs text-slate-500">{k === 'atiendex' ? 'Turnos: agenda + recepcionista 24/7' : k === 'pack' ? 'CRM + bot de WhatsApp' : k === 'crm' ? 'Solo el CRM' : 'Solo el bot'}</div>
            </button>
          ))}
        </div>
      </Card>

      <Card titulo="Datos">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre visible">
            <Input value={nombre} required onChange={(e) => { setNombre(e.target.value); if (!slugTocado) setSlug(aSlug(e.target.value)); }} placeholder="Inmobiliaria del Centro" />
          </Field>
          <Field label="Slug" ayuda="Minúsculas, números y guiones. Es el subdominio del CRM y va en los webhooks: /api/t/<slug>/...">
            <Input value={slug} required aria-invalid={!!errorSlug} onChange={(e) => { setSlug(e.target.value.toLowerCase()); setSlugTocado(true); }} placeholder="inmobiliaria-centro" />
            {errorSlug && <span className="block text-xs text-red-600 mt-1">{errorSlug}</span>}
          </Field>
          <div className="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm">
            <span className="text-slate-500">URL del CRM: </span>
            {cfg?.base_domain
              ? <span className="font-mono break-all">https://{slug && !errorSlug ? slug : '<slug>'}.{cfg.base_domain}</span>
              : <span className="text-amber-700">{cfg ? 'el backend no tiene BASE_DOMAIN: el CRM se abre solo por los dominios propios' : '…'}</span>}
          </div>
          {atiendex && (
            <div className="sm:col-span-2">
              <Field label="Rubro del negocio" grupo ayuda="Le carga los servicios típicos del rubro (editables) y el nombre del recepcionista. En salud el bot nunca pide datos médicos.">
                <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
                  {(cfg?.rubros_agenda || []).map((r) => (
                    <button key={r.key} type="button" onClick={() => setRubroAgenda(r.key)} aria-pressed={rubroAgenda === r.key}
                      className={`text-left rounded-lg border px-3 py-2 text-sm ${rubroAgenda === r.key ? 'border-red-500 bg-red-50 ring-1 ring-red-500' : 'border-slate-200 hover:bg-slate-50'}`}>
                      <span className="font-semibold text-slate-900">{r.nombre}</span>{r.es_salud && <span className="block text-xs text-slate-500">Salud</span>}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          )}
          <div className={`sm:col-span-2 ${atiendex ? 'hidden' : ''}`}>
            <Field label="Rubro" grupo ayuda="Carga las etapas del embudo, los campos, las etiquetas, las plantillas y los prompts del bot y del agente. El cliente después lo adapta desde Configuración.">
              <div className="grid gap-2 sm:grid-cols-3">
                {(cfg?.rubros || []).map((r) => (
                  <button key={r.key} type="button" onClick={() => elegirRubro(r.key)} aria-pressed={rubro === r.key}
                    className={`text-left rounded-lg border px-3 py-2 ${rubro === r.key ? 'border-orange-500 bg-orange-50 ring-1 ring-orange-500' : 'border-slate-200 hover:bg-slate-50'}`}>
                    <div className="text-sm font-semibold text-slate-900">{r.nombre}</div>
                    <div className="text-xs text-slate-500">{r.descripcion}</div>
                  </button>
                ))}
                {!cfg && <span className="text-sm text-slate-400">Cargando rubros…</span>}
              </div>
            </Field>
          </div>
          <Field label="Plan">
            <Select value={plan} onChange={(e) => elegirPlan(e.target.value)}>
              {PLANES_VENTA.filter(([k]) => k.startsWith('atx_') === atiendex).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Prueba gratis" ayuda="El primer abono se genera cuando termina la prueba. Vacío = los días del plan (IA → Planes).">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pruebaGratis} onChange={(e) => setPruebaGratis(e.target.checked)} /> Con prueba</label>
              {pruebaGratis && <Input type="number" min="1" max="365" placeholder="días del plan" value={pruebaDias} onChange={(e) => setPruebaDias(e.target.value)} className="w-36" />}
            </div>
          </Field>
          <Field label="Zona horaria">
            <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>{ZONAS.map((z) => <option key={z}>{z}</option>)}</Select>
          </Field>
          <Field label="Dominios propios (opcional)" ayuda="Del cliente, separados por coma. Ej: crm.cliente.com.ar. El subdominio de arriba funciona sin cargarlo.">
            <Input value={dominios} onChange={(e) => setDominios(e.target.value)} placeholder="crm.cliente.com.ar" />
          </Field>
          {!atiendex && (
            <Field label="Marcas" ayuda="Separadas por coma; la primera es la default">
              <Input value={marcas} onChange={(e) => setMarcas(e.target.value)} placeholder="fiat, jeep" />
            </Field>
          )}
          <Field label="Color primario">
            <div className="flex gap-2"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 rounded border border-slate-300" /><Input value={color} onChange={(e) => setColor(e.target.value)} /></div>
          </Field>
          <Field label="Logo (URL, opcional)"><Input value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="https://…/logo.png" /></Field>
          <Field label="URL del bot de WhatsApp (opcional)"><Input value={waBotUrl} onChange={(e) => setWaBotUrl(e.target.value)} placeholder="https://api…/wa-cliente" /></Field>
        </div>
      </Card>

      {modo === 'existente' && (
        <Card titulo="Base existente">
          <div className="space-y-4">
            <Field label="Connection string" ayuda="Se guarda cifrada. Ej: mysql://usuario:clave@host:puerto/base">
              <Input value={dbUrl} required onChange={(e) => setDbUrl(e.target.value)} placeholder="mysql://…" autoComplete="off" />
            </Field>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={migrar} onChange={(e) => setMigrar(e.target.checked)} className="mt-1" />
              <span>Correr las migraciones ahora<span className="block text-xs text-slate-500">Destildalo para registrar la base y migrar después (ej. fuera de horario).</span></span>
            </label>
          </div>
        </Card>
      )}

      <Card titulo={modo === 'nuevo' ? 'Owner (obligatorio)' : 'Owner (opcional: solo si la base no tiene uno)'}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Email"><Input type="email" value={ownerEmail} required={modo === 'nuevo'} onChange={(e) => setOwnerEmail(e.target.value)} /></Field>
          <Field label="Nombre"><Input value={ownerNombre} onChange={(e) => setOwnerNombre(e.target.value)} /></Field>
          {!invitarOwner && <Field label="Contraseña" ayuda="Mínimo 8 caracteres"><Input type="password" value={ownerPass} minLength={8} required={modo === 'nuevo' || !!ownerEmail} onChange={(e) => setOwnerPass(e.target.value)} autoComplete="new-password" /></Field>}
        </div>
        <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-0.5" checked={invitarOwner} onChange={(e) => setInvitarOwner(e.target.checked)} />
          <span>Invitar al dueño por email<span className="block text-xs text-slate-500">Le llega un link para elegir su contraseña (vence en 72 h). Destildalo para ponerle una contraseña vos.</span></span>
        </label>
      </Card>

      <Card titulo="Módulos">
        <div className="grid gap-2 sm:grid-cols-2">
          {MODULOS.map((m) => (
            <label key={m.key} className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50">
              <input type="checkbox" checked={!!modulos[m.key]} onChange={(e) => setModulos({ ...modulos, [m.key]: e.target.checked })} className="mt-1" />
              <span className="text-sm"><span className="font-medium">{m.nombre}</span><span className="block text-xs text-slate-500">{m.ayuda}</span></span>
            </label>
          ))}
        </div>
      </Card>

      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        <Button type="button" variante="secundario" onClick={() => ir('')}>Cancelar</Button>
        <Button type="submit" disabled={enviando || !!errorSlug}>{enviando ? 'Creando… (puede tardar)' : 'Crear tenant'}</Button>
      </div>
    </form>
  );
}
