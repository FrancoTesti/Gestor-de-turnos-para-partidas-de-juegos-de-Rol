import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useUser } from '../context/UserContext';
import { Alert } from '../components/ui';
import { EyeClosedIcon, EyeOpenIcon } from '../components/ui/Icons';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import './AuthPages.css';

// Las reglas repiten las del backend (schemas/user.schema.ts) para avisar antes
// de mandar el formulario. El servidor vuelve a validar: esto no lo reemplaza.
const registroSchema = z
  .object({
    nombreUsuario: z
      .string()
      .trim()
      .min(2, 'El nombre y apellido debe tener al menos 2 caracteres.'),
    nickname: z.string().trim().min(3, 'El nickname debe tener al menos 3 caracteres.'),
    contrasena: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres.'),
    repetida: z.string(),
  })
  .refine((datos) => datos.contrasena === datos.repetida, {
    message: 'Las dos contraseñas no coinciden.',
    path: ['repetida'],
  });

type ErroresRegistro = Partial<
  Record<'nombreUsuario' | 'nickname' | 'contrasena' | 'repetida', string>
>;

export function RegisterPage() {
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [nickname, setNickname] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [repetida, setRepetida] = useState('');
  const [verContrasena, setVerContrasena] = useState(false);
  const [verRepetida, setVerRepetida] = useState(false);
  const [tipo, setTipo] = useState<'jugador' | 'anfitrion'>('jugador');
  const { registrarUsuario, mensaje, limpiarMensaje } = useUser();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [erroresCampo, setErroresCampo] = useState<ErroresRegistro>({});
  const [busy, setBusy] = useState(false);

  const handleRegister = async (evento?: FormEvent) => {
    evento?.preventDefault();
    setError('');
    setErroresCampo({});
    const validacion = registroSchema.safeParse({
      nombreUsuario,
      nickname,
      contrasena,
      repetida,
    });
    if (!validacion.success) {
      const errs: ErroresRegistro = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresRegistro;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErroresCampo(errs);
      return;
    }

    setBusy(true);
    try {
      await registrarUsuario(
        validacion.data.nombreUsuario,
        validacion.data.nickname,
        validacion.data.contrasena,
        tipo,
      );
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-top-bar">
        <ThemeToggle />
      </div>
      <main className="auth-page">
        <div className="auth-header">
          <h2>Registrarse</h2>
          <p className="auth-subtitle">Crea tu cuenta de jugador o anfitrión</p>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}

        {mensaje && <Alert type="success" message={mensaje} onClose={limpiarMensaje} />}

        <form className="auth-form" onSubmit={handleRegister} noValidate>
          <div className="auth-campo">
            <label htmlFor="registro-nombre">Nombre y apellido</label>
            <input
              id="registro-nombre"
              name="nombreUsuario"
              autoComplete="name"
              placeholder="Nombre y apellido"
              value={nombreUsuario}
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                setNombreUsuario(e.target.value);
                setErroresCampo((prev) => ({ ...prev, nombreUsuario: undefined }));
              }}
              disabled={busy}
            />
            {erroresCampo.nombreUsuario && (
              <span className="campo-error">{erroresCampo.nombreUsuario}</span>
            )}
          </div>

          <div className="auth-campo">
            <label htmlFor="registro-nickname">Nickname</label>
            <input
              id="registro-nickname"
              name="nickname"
              autoComplete="username"
              placeholder="Nickname"
              value={nickname}
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                setNickname(e.target.value);
                setErroresCampo((prev) => ({ ...prev, nickname: undefined }));
              }}
              disabled={busy}
            />
            {erroresCampo.nickname && <span className="campo-error">{erroresCampo.nickname}</span>}
            <small className="auth-ayuda">
              Con este nombre vas a iniciar sesión; no puede repetirse.
            </small>
          </div>

          <div className="auth-campo">
            <label htmlFor="registro-contrasena">Contraseña</label>
            <div className="auth-input-wrapper">
              <input
                id="registro-contrasena"
                name="contrasena"
                type={verContrasena ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Contraseña"
                value={contrasena}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  setContrasena(e.target.value);
                  setErroresCampo((prev) => ({ ...prev, contrasena: undefined }));
                }}
                disabled={busy}
              />
              <button
                type="button"
                className="auth-toggle-password"
                onClick={() => setVerContrasena(!verContrasena)}
                title={verContrasena ? 'Ocultar contraseña' : 'Ver contraseña'}
                aria-label={verContrasena ? 'Ocultar contraseña' : 'Ver contraseña'}
                disabled={busy}
              >
                {verContrasena ? <EyeOpenIcon /> : <EyeClosedIcon />}
              </button>
            </div>
            {erroresCampo.contrasena && (
              <span className="campo-error">{erroresCampo.contrasena}</span>
            )}
            <small className="auth-ayuda">Mínimo 6 caracteres.</small>
          </div>

          <div className="auth-campo">
            <label htmlFor="registro-repetida">Repetir contraseña</label>
            <div className="auth-input-wrapper">
              <input
                id="registro-repetida"
                name="repetirContrasena"
                type={verRepetida ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repetir contraseña"
                value={repetida}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  setRepetida(e.target.value);
                  setErroresCampo((prev) => ({ ...prev, repetida: undefined }));
                }}
                disabled={busy}
              />
              <button
                type="button"
                className="auth-toggle-password"
                onClick={() => setVerRepetida(!verRepetida)}
                title={verRepetida ? 'Ocultar contraseña' : 'Ver contraseña'}
                aria-label={verRepetida ? 'Ocultar contraseña' : 'Ver contraseña'}
                disabled={busy}
              >
                {verRepetida ? <EyeOpenIcon /> : <EyeClosedIcon />}
              </button>
            </div>
            {erroresCampo.repetida && <span className="campo-error">{erroresCampo.repetida}</span>}
          </div>

          <fieldset className="auth-tipo">
            <legend>Tipo de cuenta</legend>
            <label>
              <input
                type="radio"
                name="tipo"
                checked={tipo === 'jugador'}
                onChange={() => setTipo('jugador')}
                disabled={busy}
              />
              Jugador
            </label>
            <label>
              <input
                type="radio"
                name="tipo"
                checked={tipo === 'anfitrion'}
                onChange={() => setTipo('anfitrion')}
                disabled={busy}
              />
              Anfitrión
            </label>
            <small className="auth-ayuda">
              Después podés sumar el otro perfil desde la pantalla «Mis perfiles».
            </small>
          </fieldset>

          <button type="submit" className="auth-primario" disabled={busy} aria-busy={busy}>
            {busy ? 'Registrando…' : 'Registrar'}
          </button>
          <button type="button" className="auth-secundario" onClick={() => navigate('/login')}>
            Ir a Login
          </button>
        </form>
      </main>
    </div>
  );
}
