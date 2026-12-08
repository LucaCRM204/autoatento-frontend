/**
 * Alta en 15 minutos: rubro -> servicios típicos del rubro (editables) -> equipo y horarios ->
 * conectar WhatsApp con QR -> probar el bot -> listo. Cada paso se guarda: se puede cortar y seguir después.
 */
import { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { agenda, type Horario, type PasoAlta, type Plantilla, type Resumen, type Rubro } from './api';
import { Boton, Cargando, LogoAtiendex } from './ui';
import Horarios from './Horarios';
import PruebaBot from './PruebaBot';
import WhatsAppConexion from '../components/WhatsAppConexion';
import { avisar, mensajeDeError } from '../ui/avisos';

const PASOS: Array<{ k: PasoAlta; t: string }> = [
  { k: 'rubro', t: 'Rubro' }, { k: 'servicios', t: 'Servicios' }, { k: 'equipo', t: 'Equipo' }, { k: 'whatsapp', t: 'WhatsApp' }, { k: 'probar', t: 'Probar' }, { k: 'listo', t: 'Listo' },
];
type ServAlta = { id?: number; nombre: string; duracion_min: number; precio: number | ''; sena_monto: number | ''; indicaciones: string; pide_sena?: boolean };
type ProfAlta = { id?: number; nombre: string; horarios: Horario[] };

export default function AltaAsistente({ res, onCambio, onTerminar }: { res: Resumen; onCambio: () => void; onTerminar: () => void }) {
  const [paso, setPaso] = useState<PasoAlta>(res.alta.paso || 'rubro');
  const [rubros, setRubros] = useState<Rubro[]>(res.rubros);
  const [plantilla, setPlantilla] = useState<Plantilla | null>(null);
  const [servs, setServs] = useState<ServAlta[]>([]);
  const [profs, setProfs] = useState<ProfAlta[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const idx = PASOS.findIndex((p) => p.k === paso);

  useEffect(() => {
    agenda.alta().then((r) => { setRubros(r.rubros); setPlantilla(r.plantilla); }).catch(() => {});
  }, []);
  // Servicios: los que ya hay o, si no hay, los de la plantilla del rubro
  useEffect(() => {
    const ya = res.servicios.filter((s) => s.activo);
    if (ya.length) setServs(ya.map((s) => ({ id: s.id, nombre: s.nombre, duracion_min: s.duracion_min, precio: s.precio ?? '', sena_monto: s.sena_monto ?? '', indicaciones: s.indicaciones || '' })));
    else if (plantilla) setServs(plantilla.servicios.map((s) => ({ nombre: s.nombre, duracion_min: s.duracion_min, precio: '', sena_monto: '', indicaciones: s.indicaciones || '', pide_sena: !!(s as { pide_sena?: boolean }).pide_sena })));
  }, [plantilla, res.servicios]);
  useEffect(() => {
    const ya = res.profesionales.filter((p) => p.activo);
    if (ya.length) setProfs(ya.map((p) => ({ id: p.id, nombre: p.nombre, horarios: p.horarios })));
    else setProfs([{ nombre: '', horarios: plantilla?.horario || [1, 2, 3, 4, 5].map((dia) => ({ dia, desde: '09:00', hasta: '18:00' })) }]);
  }, [plantilla, res.profesionales]);

  const correr = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try { await fn(); } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  };
  const ir = (k: PasoAlta) => correr(async () => { await agenda.altaPaso(k); setPaso(k); onCambio(); });

  const elegirRubro = (k: string) => correr(async () => {
    const r = await agenda.elegirRubro(k);
    setPlantilla(r.plantilla);
    if (!res.servicios.length) setServs(r.plantilla.servicios.map((s) => ({ nombre: s.nombre, duracion_min: s.duracion_min, precio: '', sena_monto: '', indicaciones: s.indicaciones || '', pide_sena: !!(s as { pide_sena?: boolean }).pide_sena })));
    setPaso('servicios');
    onCambio();
  });
  const guardarServicios = () => correr(async () => {
    const lista = servs.filter((s) => s.nombre.trim());
    if (!lista.length) throw new Error('Cargá al menos un servicio');
    await agenda.altaServicios(lista.map((s) => ({ id: s.id, nombre: s.nombre.trim(), duracion_min: Number(s.duracion_min) || 30, precio: s.precio === '' ? null : Number(s.precio), sena_monto: s.sena_monto === '' ? null : Number(s.sena_monto), indicaciones: s.indicaciones || null })));
    setPaso('equipo');
    onCambio();
  });
  const guardarEquipo = () => correr(async () => {
    const lista = profs.filter((p) => p.nombre.trim());
    if (!lista.length) throw new Error('Cargá al menos una persona que atienda');
    await agenda.altaEquipo(lista.map((p) => ({ id: p.id, nombre: p.nombre.trim(), horarios: p.horarios })));
    setPaso('whatsapp');
    onCambio();
  });
  const terminar = () => correr(async () => { await agenda.altaPaso('listo'); avisar('¡Listo! Tu recepcionista ya está trabajando', 'ok'); onCambio(); onTerminar(); });

  const max = res.max_profesionales;
  return (
    <div className="mx-auto max-w-3xl space-y-5 py-2">
      <div className="flex items-center gap-3">
        <LogoAtiendex size={40} />
        <div>
          <h1 className="text-2xl font-extrabold">Armemos tu recepcionista</h1>
          <p className="text-sm text-atx-suave">Son unos 15 minutos. Todo se puede cambiar después.</p>
        </div>
      </div>
      <ol className="flex gap-1 overflow-x-auto" aria-label="Pasos">
        {PASOS.map((p, i) => (
          <li key={p.k} className={`flex min-w-[5.5rem] flex-1 items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold ${i === idx ? 'border-atx-rojo text-atx-texto' : i < idx ? 'border-atx-borde text-atx-ok' : 'border-atx-borde text-atx-suave'}`} aria-current={i === idx ? 'step' : undefined}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${i < idx ? 'bg-atx-ok text-white' : i === idx ? 'bg-atx-rojo text-white' : 'bg-atx-panel2'}`}>{i < idx ? <Check size={12} /> : i + 1}</span>
            {p.t}
          </li>
        ))}
      </ol>

      <section className="rounded-2xl border border-atx-borde bg-atx-panel p-4 sm:p-6">
        {paso === 'rubro' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">¿Qué tipo de negocio es?</h2>
            <p className="text-sm text-atx-suave">Te cargamos los servicios típicos del rubro para que solo ajustes precios y duraciones.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {rubros.map((r) => (
                <button key={r.key} type="button" disabled={ocupado} onClick={() => elegirRubro(r.key)}
                  className={`rounded-xl border px-3 py-3 text-left font-semibold hover:border-atx-rojo ${res.alta.rubro === r.key ? 'border-atx-rojo bg-atx-rojo/10' : 'border-atx-borde bg-atx-panel2'}`}>
                  {r.nombre}{r.es_salud && <span className="block text-xs font-normal text-atx-suave">Salud</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {paso === 'servicios' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">Servicios y precios</h2>
            <p className="text-sm text-atx-suave">El bot los usa para dar turnos (con la duración justa) y para contestar precios. Si dejás el precio vacío, dice "a consultar".</p>
            <div className="space-y-2">
              {servs.map((s, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-atx-borde p-2 sm:grid-cols-[2fr,1fr,1fr,1fr,auto]">
                  <input className="atx-campo col-span-2 sm:col-span-1" aria-label="Servicio" placeholder="Servicio" value={s.nombre} onChange={(e) => setServs(servs.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} />
                  <label className="text-xs text-atx-suave">Minutos<input type="number" min={5} step={5} className="atx-campo mt-0.5" value={s.duracion_min} onChange={(e) => setServs(servs.map((x, j) => (j === i ? { ...x, duracion_min: Number(e.target.value) } : x)))} /></label>
                  <label className="text-xs text-atx-suave">Precio $<input type="number" min={0} className="atx-campo mt-0.5" value={s.precio} onChange={(e) => setServs(servs.map((x, j) => (j === i ? { ...x, precio: e.target.value === '' ? '' : Number(e.target.value) } : x)))} /></label>
                  <label className="text-xs text-atx-suave">Seña ${s.pide_sena ? ' (sugerida)' : ''}<input type="number" min={0} className="atx-campo mt-0.5" placeholder="no" value={s.sena_monto} onChange={(e) => setServs(servs.map((x, j) => (j === i ? { ...x, sena_monto: e.target.value === '' ? '' : Number(e.target.value) } : x)))} /></label>
                  <button type="button" className="self-end p-2 text-atx-suave hover:text-atx-rojo" aria-label={`Quitar ${s.nombre || 'servicio'}`} onClick={() => setServs(servs.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
                  {s.indicaciones && <p className="col-span-full text-xs text-atx-suave">Indicaciones: {s.indicaciones}</p>}
                </div>
              ))}
            </div>
            <Boton variante="secundario" chico onClick={() => setServs([...servs, { nombre: '', duracion_min: 30, precio: '', sena_monto: '', indicaciones: '' }])}><Plus size={14} /> Agregar servicio</Boton>
          </div>
        )}

        {paso === 'equipo' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">¿Quiénes atienden y cuándo?</h2>
            <p className="text-sm text-atx-suave">El bot ofrece solo los horarios de cada uno. Si un cliente pide a alguien en particular, le ofrece solo sus horarios.{max !== null ? ` Tu plan incluye hasta ${max}.` : ''}</p>
            {profs.map((p, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-atx-borde p-3">
                <div className="flex gap-2">
                  <input className="atx-campo" aria-label="Nombre de quien atiende" placeholder="Nombre (ej. Nico, Dra. Gómez)" value={p.nombre} onChange={(e) => setProfs(profs.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} />
                  {profs.length > 1 && !p.id && <button type="button" className="p-2 text-atx-suave hover:text-atx-rojo" aria-label="Quitar" onClick={() => setProfs(profs.filter((_, j) => j !== i))}><Trash2 size={16} /></button>}
                </div>
                <Horarios valor={p.horarios} onChange={(h) => setProfs(profs.map((x, j) => (j === i ? { ...x, horarios: h } : x)))} />
              </div>
            ))}
            {(max === null || profs.length < max) && <Boton variante="secundario" chico onClick={() => setProfs([...profs, { nombre: '', horarios: profs[0]?.horarios || [] }])}><Plus size={14} /> Sumar otra persona</Boton>}
          </div>
        )}

        {paso === 'whatsapp' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">Conectá el WhatsApp del negocio</h2>
            <p className="text-sm text-atx-suave">En el celular del negocio: WhatsApp → Dispositivos vinculados → Vincular un dispositivo, y escaneá el código. Si el dueño escribe desde el celular en una charla, el bot se calla en esa charla.</p>
            <div className="atx-hoja p-3"><WhatsAppConexion /></div>
          </div>
        )}

        {paso === 'probar' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">Probá a tu recepcionista</h2>
            <p className="text-sm text-atx-suave">Escribile como un cliente: pedí precios, un turno, cancelalo. Es una charla de prueba: no sale por WhatsApp.</p>
            <PruebaBot nombreBot={res.ajustes.bot.nombre} />
          </div>
        )}

        {paso === 'listo' && (
          <div className="space-y-2 text-center">
            <h2 className="text-2xl font-extrabold">¡Listo!</h2>
            <p className="text-atx-suave">Tu recepcionista contesta las 24 horas, da turnos, manda recordatorios y avisa a la lista de espera.</p>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Boton variante="fantasma" disabled={idx <= 0 || ocupado} onClick={() => ir(PASOS[idx - 1].k)}>Atrás</Boton>
        <div className="flex flex-wrap gap-2">
          {paso !== 'listo' && <Boton variante="fantasma" onClick={onTerminar}>Seguir después</Boton>}
          {paso === 'servicios' && <Boton onClick={guardarServicios} disabled={ocupado}>Guardar y seguir</Boton>}
          {paso === 'equipo' && <Boton onClick={guardarEquipo} disabled={ocupado}>Guardar y seguir</Boton>}
          {paso === 'whatsapp' && <Boton onClick={() => ir('probar')} disabled={ocupado}>Seguir</Boton>}
          {paso === 'probar' && <Boton onClick={() => ir('listo')} disabled={ocupado}>Seguir</Boton>}
          {paso === 'listo' && <Boton onClick={terminar} disabled={ocupado}>Ir a la agenda</Boton>}
        </div>
      </div>
      {ocupado && <Cargando texto="Guardando…" />}
    </div>
  );
}
