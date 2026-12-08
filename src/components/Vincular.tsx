/**
 * /vincular?token=...  (o /t/<slug>/vincular?token=...)
 * Página pública del link de vinculación: quien tiene el teléfono del negocio ve el QR y lo escanea.
 * Sin login: el token (un solo uso, 1 hora) es el permiso, y solo sirve para conectar ese número.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { mensajeDeError } from '../ui/avisos';
import { useTenant } from '../tenant/useTenant';
import { BrandMark, PoweredBy } from '../tenant/branding';

type Estado = { cuenta: string; estado: string; qr: string | null; telefono: string | null; usado: boolean };

export default function Vincular() {
  const { tenant, nombreMarca } = useTenant();
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [e, setE] = useState<Estado | null>(null);
  const [error, setError] = useState('');
  const [pidiendo, setPidiendo] = useState(false);
  const ruta = `/vincular/${encodeURIComponent(token)}`;

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(ruta);
      setE(data);
    } catch (err) {
      setError(mensajeDeError(err, 'El link no es válido'));
    }
  }, [ruta]);

  useEffect(() => {
    if (token) cargar(); else setError('Falta el código del link. Abrilo tal cual te llegó.');
  }, [token, cargar]);

  const esperando = e?.estado === 'esperando_qr' || e?.estado === 'conectando';
  useEffect(() => {
    if (!esperando || e?.usado) return;
    const i = setInterval(cargar, 3000);
    return () => clearInterval(i);
  }, [esperando, e?.usado, cargar]);

  const pedirQr = async () => {
    setPidiendo(true);
    setError('');
    try {
      const { data } = await api.post(`${ruta}/conectar`, {}, { timeout: 30000 });
      setE(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo pedir el código QR'));
    } finally {
      setPidiendo(false);
    }
  };

  return (
    <div className="min-h-screen bg-fondo flex items-center justify-center p-4">
      <div className="bg-white border border-borde rounded-2xl shadow-sm p-8 w-full max-w-md space-y-4">
        <div className="flex items-center gap-3">
          <BrandMark tenant={tenant} size={40} />
          <div className="font-semibold text-gray-900">{e?.cuenta || nombreMarca}</div>
        </div>
        <h1 className="text-xl font-bold text-gray-900">Conectar WhatsApp</h1>
        {error && !e && <p className="text-sm text-red-600">{error}</p>}
        {e?.usado || e?.estado === 'conectado' ? (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            ¡Listo! El WhatsApp {e.telefono ? <b>+{e.telefono}</b> : null} quedó conectado y el bot ya está respondiendo. Podés cerrar esta página.
          </div>
        ) : e && (
          <>
            {e.estado === 'esperando_qr' && e.qr ? (
              <div className="flex flex-col items-center gap-3">
                <img src={e.qr} alt="Código QR para vincular WhatsApp" width={260} height={260} className="h-[260px] w-[260px]" />
                <ol className="list-decimal pl-5 text-sm text-gray-700 space-y-1">
                  <li>Abrí WhatsApp en el teléfono del negocio.</li>
                  <li>Tocá <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b>.</li>
                  <li>Apuntá la cámara a este código. Se renueva solo cada unos segundos.</li>
                </ol>
              </div>
            ) : e.estado === 'sin_respuesta' ? (
              <p className="text-sm text-red-600">El servicio de WhatsApp no responde en este momento. Probá de nuevo en unos minutos.</p>
            ) : (
              <>
                <p className="text-sm text-gray-600">Vas a ver un código QR para escanear con el WhatsApp del negocio. Tené el teléfono a mano.</p>
                <button type="button" onClick={pedirQr} disabled={pidiendo} className="w-full py-2.5 rounded-lg bg-acento hover:bg-acento-hover text-white font-medium disabled:opacity-50">
                  {pidiendo ? 'Pidiendo el código…' : 'Mostrar el código QR'}
                </button>
              </>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <p className="text-xs text-gray-500">Este link sirve una sola vez y vence en 1 hora. Solo sirve para conectar el número: no da acceso a nada más.</p>
          </>
        )}
        <div className="text-center pt-2"><PoweredBy /></div>
      </div>
    </div>
  );
}
