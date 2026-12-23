/**
 * /restablecer?token=...  (o /t/<slug>/restablecer?token=...)
 * Sirve para las dos cosas: aceptar una invitación (elegir la primera
 * contraseña) y recuperar la contraseña. Sin token muestra el formulario de
 * "olvidé mi contraseña".
 */
import { useEffect, useState, type FormEvent } from 'react';
import { mensajeDeError } from '../ui/avisos';
import { api } from '../api';
import { useTenant } from '../tenant/useTenant';
import { BrandMark, PoweredBy } from '../tenant/branding';
import { prefijoTenant } from '../tenant/rutas';

const MIN = 8;
const input = 'w-full px-3 py-2 border border-borde rounded-lg focus:outline-none focus:ring-2 focus:ring-acento';
const boton = 'w-full py-2.5 rounded-lg bg-acento hover:bg-acento-hover text-white font-medium disabled:opacity-50';

function irAlLogin() {
  window.location.href = `${prefijoTenant()}/`;
}

export default function Restablecer() {
  const { tenant, nombreMarca } = useTenant();
  const token = new URLSearchParams(window.location.search).get('token');
  return (
    <div className="min-h-screen bg-fondo flex items-center justify-center p-4">
      <div className="bg-white border border-borde rounded-2xl shadow-sm p-8 w-full max-w-md">
        <div className="flex items-center gap-3 mb-6">
          <BrandMark tenant={tenant} size={40} />
          <div className="font-semibold text-gray-900">{nombreMarca}</div>
        </div>
        {token ? <ElegirPassword token={token} /> : <Olvide />}
        <div className="text-center mt-8"><PoweredBy /></div>
      </div>
    </div>
  );
}

function ElegirPassword({ token }: { token: string }) {
  const [info, setInfo] = useState<{ email: string; nombre: string; tipo: 'reset' | 'invitacion' } | null>(null);
  const [error, setError] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [listo, setListo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api.get(`/auth/restablecer/${encodeURIComponent(token)}`)
      .then(({ data }) => setInfo(data))
      .catch((e) => setError(e?.response?.data?.error || 'El link no es válido'));
  }, [token]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (pass.length < MIN) return setError(`La contraseña tiene que tener al menos ${MIN} caracteres`);
    if (pass !== pass2) return setError('Las contraseñas no coinciden');
    setEnviando(true);
    setError('');
    try {
      await api.post('/auth/restablecer', { token, password: pass });
      setListo(true);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo guardar la contraseña'));
    } finally {
      setEnviando(false);
    }
  };

  if (listo) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-gray-900">¡Listo!</h1>
        <p className="text-sm text-gray-600">Ya podés entrar con tu email y la contraseña nueva.</p>
        <button className={boton} onClick={irAlLogin}>Ir a iniciar sesión</button>
      </div>
    );
  }
  if (!info) {
    return error
      ? (
        <div className="space-y-4">
          <h1 className="text-xl font-bold text-gray-900">Link vencido</h1>
          <p className="text-sm text-gray-600">{error}</p>
          <button className={boton} onClick={() => { window.location.search = ''; }}>Pedir un link nuevo</button>
        </div>
      )
      : <div className="text-sm text-gray-500">Verificando el link…</div>;
  }
  return (
    <form onSubmit={enviar} className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">{info.tipo === 'invitacion' ? `Hola ${info.nombre || ''}` : 'Contraseña nueva'}</h1>
      <p className="text-sm text-gray-600">
        {info.tipo === 'invitacion' ? 'Elegí tu contraseña para entrar al CRM.' : 'Elegí una contraseña nueva para'} <strong>{info.email}</strong>
      </p>
      <input type="password" className={input} placeholder={`Contraseña (mínimo ${MIN} caracteres)`} value={pass} onChange={(e) => setPass(e.target.value)} autoFocus autoComplete="new-password" />
      <input type="password" className={input} placeholder="Repetila" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={enviando} className={boton}>{enviando ? 'Guardando…' : 'Guardar contraseña'}</button>
    </form>
  );
}

export function Olvide({ onVolver }: { onVolver?: () => void }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError('');
    try {
      const { data } = await api.post('/auth/olvide', { email });
      setMsg(data.mensaje || 'Si el email está registrado, te mandamos un link.');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo enviar el pedido'));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <form onSubmit={enviar} className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Recuperar contraseña</h1>
      {msg ? (
        <>
          <p className="text-sm text-green-700">{msg}</p>
          <p className="text-xs text-gray-500">¿No te llega en unos minutos? Revisá spam o pedile al dueño de la cuenta un link para elegir tu contraseña.</p>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-600">Te mandamos un link para elegir una contraseña nueva por WhatsApp (al celular cargado en tu usuario) y por email.</p>
          <input type="text" autoCapitalize="none" spellCheck={false} required aria-label="Email o usuario" className={input} placeholder="tu@email.com o tu usuario" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={enviando} className={boton}>{enviando ? 'Enviando…' : 'Enviar link'}</button>
        </>
      )}
      <button type="button" className="w-full text-sm text-gray-600 hover:text-gray-900" onClick={onVolver || irAlLogin}>Volver a iniciar sesión</button>
    </form>
  );
}
