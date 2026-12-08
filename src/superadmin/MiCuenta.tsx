/** Mi cuenta (superadmin): cambiar la contraseña del panel sin el script. Cierra las otras sesiones. */
import { useState, type FormEvent } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Field, Input, Aviso } from './ui';
import { toast } from './formato';

const MIN = 10;

export default function MiCuenta({ email, onToken }: { email?: string; onToken: (token: string) => void }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [nueva2, setNueva2] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (nueva.length < MIN) return setError(`La contraseña nueva tiene que tener al menos ${MIN} caracteres`);
    if (nueva !== nueva2) return setError('Las contraseñas nuevas no coinciden');
    setOcupado(true);
    try {
      const r = await sa.post('/me/clave', { actual, nueva });
      onToken(r.data.token);
      setActual(''); setNueva(''); setNueva2('');
      toast('Contraseña cambiada. Las otras sesiones del panel se cerraron.');
    } catch (err) {
      setError(errorDe(err));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="max-w-lg space-y-4">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Mi cuenta</h1>
      <Card titulo="Cambiar mi contraseña">
        <form onSubmit={enviar} className="space-y-3">
          {email && <p className="text-sm text-slate-600">Usuario: <b>{email}</b></p>}
          <Field label="Contraseña actual"><Input type="password" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" required /></Field>
          <Field label="Contraseña nueva" ayuda={`Mínimo ${MIN} caracteres.`}><Input type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" required /></Field>
          <Field label="Repetila"><Input type="password" value={nueva2} onChange={(e) => setNueva2(e.target.value)} autoComplete="new-password" required /></Field>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <Button type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Cambiar contraseña'}</Button>
          <p className="text-xs text-slate-500">Se guarda solo cifrada. Al cambiarla se cierran tus otras sesiones del panel (esta sigue abierta). Queda en Auditoría.</p>
        </form>
      </Card>
    </div>
  );
}
