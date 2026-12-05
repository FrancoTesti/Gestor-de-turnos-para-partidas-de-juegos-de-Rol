import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useUser } from '../context/UserContext';
import { Alert } from '../components/ui';
import { EyeClosedIcon, EyeOpenIcon } from '../components/ui/Icons';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import './AuthPages.css';

const loginSchema = z.object({
  nickname: z.string().trim().min(1, 'El nickname es obligatorio.'),
  contrasena: z.string().min(1, 'La contraseña es obligatoria.'),
});

type ErroresLogin = Partial<Record<keyof z.infer<typeof loginSchema>, string>>;

export function LoginPage() {
  const [nickname, setNickname] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [verContrasena, setVerContrasena] = useState(false);
  const [errorLogin, setErrorLogin] = useState('');
  const [erroresCampo, setErroresCampo] = useState<ErroresLogin>({});
  const { usuarioLogueado, loguearse, mensaje, limpiarMensaje } = useUser();
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  // Si ya está logueado, redirige a dashboard
  useEffect(() => {
    if (usuarioLogueado) {
      navigate('/dashboard');
    }
  }, [usuarioLogueado, navigate]);

  const handleLogin = async (evento?: FormEvent) => {
    evento?.preventDefault();
    setErrorLogin('');
    setErroresCampo({});
    const validacion = loginSchema.safeParse({ nickname, contrasena });
    if (!validacion.success) {
      const errs: ErroresLogin = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresLogin;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErroresCampo(errs);
      setErrorLogin('Completa todos los campos');
      return;
    }

    setBusy(true);
    try {
      await loguearse(validacion.data.nickname, validacion.data.contrasena);
      navigate('/dashboard');
    } catch (err) {
      setErrorLogin(err instanceof Error ? err.message : 'No se pudo iniciar sesión');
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
          <h2>Iniciar Sesión</h2>
          <p className="auth-subtitle">Gestor de Turnos para Partidas de Rol</p>
        </div>

        {mensaje && <Alert type="success" message={mensaje} onClose={limpiarMensaje} />}

        {errorLogin && (
          <Alert type="error" message={errorLogin} onClose={() => setErrorLogin('')} />
        )}

        <form className="auth-form" onSubmit={handleLogin} noValidate>
          <div className="auth-campo">
            <label htmlFor="login-nickname">Nickname</label>
            <input
              id="login-nickname"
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
          </div>

          <div className="auth-campo">
            <label htmlFor="login-contrasena">Contraseña</label>
            <div className="auth-input-wrapper">
              <input
                id="login-contrasena"
                name="contrasena"
                type={verContrasena ? 'text' : 'password'}
                autoComplete="current-password"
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
          </div>

          <button type="submit" className="auth-primario" disabled={busy} aria-busy={busy}>
            {busy ? 'Ingresando…' : 'Ingresar'}
          </button>
          <button type="button" className="auth-secundario" onClick={() => navigate('/register')}>
            Registrar
          </button>
        </form>

        <p className="auth-nota">
          ¿Todavía no tenés cuenta? Registrate eligiendo si vas a jugar o a dirigir partidas.
        </p>
      </main>
    </div>
  );
}
