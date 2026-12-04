import { useCallback, useState } from 'react';
import { useUser } from '../context/UserContext';
import { useTheme, type Theme, type AccentColor } from '../context/ThemeContext';
import { UserForm, type UserFormData } from '../components/usuarios/UserForm';
import { UserAvatar } from '../components/usuarios/UserList';
import { Loading } from '../components/ui/Loading';
import { CheckIcon, Modal, NoticeModal } from '../components/ui';
import { DonorTitleBadge } from '../components/donaciones/DonorTitleBadge';
import { updateUser } from '../services/user.service';
import { updatePlayer, createPlayer, deletePlayer } from '../services/player.service';
import { createHost, deleteHost } from '../services/host.service';
import { getMyDonationSummary, selectDonationTitle } from '../services/donation.service';
import { api } from '../services/api';
import { useCarga } from '../hooks/useCarga';
import type { Anfitrion, DonationTitle, Jugador, ResumenDonador } from '../interfaces';
import '../components/usuarios/users.css';
import './ProfilesPage.css';

// Pantalla de cuenta propia: datos del usuario y los dos perfiles que puede tener.
// El servidor solo autoriza operar sobre la cuenta de la sesión, así que acá no se
// ofrecen acciones sobre cuentas ajenas.
export function ProfilesPage() {
  const { usuarioLogueado, esJugador, esAnfitrion, refrescarSesion, logout, cargandoSesion } =
    useUser();
  const idSesion = usuarioLogueado?.idUsuario;
  // Solo se piden los perfiles propios, y solo los que la sesión dice que existen.
  const cargarPerfiles = useCallback(async () => {
    const [jugador, anfitrion] = await Promise.all([
      esJugador && idSesion !== undefined ? api<Jugador>(`/jugadores/${idSesion}`) : null,
      esAnfitrion && idSesion !== undefined ? api<Anfitrion>(`/anfitriones/${idSesion}`) : null,
    ]);
    return { jugador, anfitrion };
  }, [idSesion, esJugador, esAnfitrion]);
  const perfiles = useCarga(cargarPerfiles);
  const { theme, setTheme, accentColor, setAccentColor } = useTheme();
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [busy, setBusy] = useState(false);
  const [editando, setEditando] = useState(false);
  const [resumenDonador, setResumenDonador] = useState<ResumenDonador | null>(null);
  const [cargandoTitulos, setCargandoTitulos] = useState(false);
  // Baja pendiente de confirmación (se confirma en un Modal, no con window.confirm).
  const [bajaPendiente, setBajaPendiente] = useState<{
    texto: string;
    accion: () => Promise<unknown>;
    mensajeOk: string;
  } | null>(null);

  if (cargandoSesion) {
    return (
      <section className="profiles-page">
        <Loading message="Cargando configuración..." />
      </section>
    );
  }

  if (!usuarioLogueado) return null;
  const id = usuarioLogueado.idUsuario;
  // Si la sesión ya no tiene el rol, el dato cargado antes quedó viejo y no se muestra.
  const jugador = esJugador ? (perfiles.datos?.jugador ?? null) : null;
  const anfitrion = esAnfitrion ? (perfiles.datos?.anfitrion ?? null) : null;
  const perfilPendiente = (tieneRol: boolean, perfil: unknown) => tieneRol && !perfil;

  // Toda acción sigue el mismo circuito: bloquear, llamar al servidor, refrescar y avisar.
  // Si el servidor rechaza, se muestra su mensaje y no se recarga ni se simula éxito.
  const ejecutar = async (accion: () => Promise<unknown>, mensajeOk: string) => {
    setBusy(true);
    setError('');
    setAviso('');
    try {
      await accion();
      await refrescarSesion();
      perfiles.recargar();
      setAviso(mensajeOk);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  };

  const guardarCuenta = async (data: UserFormData) => {
    const { idUsuario: _ignorado, ...payload } = data;
    await updateUser(id, payload);
    setEditando(false);
    if (payload.contrasena) {
      // El token de sesión guarda el hash anterior: cambiar la contraseña la invalida.
      await logout();
      return;
    }
    await refrescarSesion();
    setError('');
    setAviso('Datos de la cuenta actualizados.');
  };

  const cargarTitulosDonador = async () => {
    setCargandoTitulos(true);
    setError('');
    try {
      const resumen = await getMyDonationSummary();
      setResumenDonador(resumen);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron consultar tus títulos de donador.');
    } finally {
      setCargandoTitulos(false);
    }
  };

  const aplicarTituloDonador = async (titulo: DonationTitle | null) => {
    setBusy(true);
    setError('');
    setAviso('');
    try {
      const resumenActualizado = await selectDonationTitle(titulo);
      setResumenDonador(resumenActualizado);
      await refrescarSesion();
      setAviso(
        titulo
          ? `Título "${titulo}" actualizado en tu perfil.`
          : 'Se quitó tu título de donador visible.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar tu título de donador.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="profiles-page">
      <div className="profiles-header">
        <p className="app-eyebrow">Ajustes del Sistema</p>
        <h1>Configuración</h1>
      </div>

      {error && (
        <p className="perfil-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="perfil-aviso" role="status">
          {aviso}
        </p>
      )}
      <NoticeModal
        isOpen={Boolean(error)}
        titulo="Aviso de Configuración"
        mensaje={error}
        onClose={() => setError('')}
      />
      <Modal
        isOpen={bajaPendiente !== null}
        title="Eliminar perfil"
        message={bajaPendiente?.texto}
        confirmText="Eliminar"
        onConfirm={() => {
          const baja = bajaPendiente;
          setBajaPendiente(null);
          if (baja) void ejecutar(baja.accion, baja.mensajeOk);
        }}
        onCancel={() => setBajaPendiente(null)}
      />

      {/* Configuración de Apariencia / Tema */}
      <article className="perfil-card">
        <h2>Apariencia y Tema</h2>
        <p className="perfil-nota">
          Personalizá el aspecto visual de la aplicación. Los cambios se guardan automáticamente en
          tu dispositivo.
        </p>

        <h3 className="perfil-subtitulo">Modo de Iluminación</h3>
        <div className="theme-options-grid">
          {(
            [
              ['dark', 'Tema Oscuro', 'Colores oscuros para inmersión rolera'],
              ['light', 'Tema Claro', 'Colores claros y nítidos para alta visibilidad'],
              ['system', 'Tema del Sistema', 'Sincronizado con la preferencia de tu dispositivo'],
            ] as [Theme, string, string][]
          ).map(([t, label, desc]) => (
            <button
              key={t}
              type="button"
              className={`theme-option-card ${theme === t ? 'active' : ''}`}
              onClick={() => setTheme(t)}
            >
              <div className="theme-option-title">{label}</div>
              <div className="theme-option-desc">{desc}</div>
              {theme === t && (
                <span className="theme-option-check">
                  <CheckIcon size={14} className="icon--check" />
                  Activo
                </span>
              )}
            </button>
          ))}
        </div>

        <h3 className="perfil-subtitulo perfil-subtitulo--acento">Color de Botones y Acentos</h3>
        <p className="perfil-nota">
          Elegí el tono característico para botones principales, badges activos y resaltados de
          combate.
        </p>
        <div className="accent-options-grid">
          {(
            [
              ['violet', 'Violeta Arcano (Por defecto)', 'El clásico tono místico rolero'],
              ['amber', 'Ámbar Forja', 'Dorado forja y pergamino antiguo'],
              ['emerald', 'Esmeralda Épica', 'Verde runa para aventureros de la naturaleza'],
              ['blue', 'Azul Hechicero', 'Zafiro de maná y control arcano'],
              ['crimson', 'Carmesí Dragón', 'Rojo furia de combate y dragones'],
            ] as [AccentColor, string, string][]
          ).map(([c, label, desc]) => (
            <button
              key={c}
              type="button"
              className={`accent-option-card ${accentColor === c ? 'active' : ''}`}
              onClick={() => setAccentColor(c)}
            >
              <div className="accent-option-header">
                <span className={`accent-dot accent-dot--${c}`} />
                <span className="theme-option-title accent-option-title">{label}</span>
              </div>
              <div className="theme-option-desc">{desc}</div>
              {accentColor === c && (
                <span className="theme-option-check">
                  <CheckIcon size={14} className="icon--check" />
                  Activo
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="button-preview">
          <span className="button-preview-label">Vista previa del botón:</span>
          <button type="button" className="btn-primary button-preview-btn">
            Botón de Acción (
            {accentColor === 'violet'
              ? 'Violeta'
              : accentColor === 'amber'
                ? 'Ámbar'
                : accentColor === 'emerald'
                  ? 'Esmeralda'
                  : accentColor === 'blue'
                    ? 'Azul'
                    : 'Carmesí'}
            )
          </button>
        </div>
      </article>

      <article className="perfil-card">
        <h2>Datos de la cuenta</h2>
        {editando ? (
          <UserForm
            usuario={usuarioLogueado}
            onGuardar={guardarCuenta}
            onCancelar={() => setEditando(false)}
          />
        ) : (
          <>
            <div className="account-header">
              <div className="account-avatar">
                <UserAvatar imagen={usuarioLogueado.imagen} nickname={usuarioLogueado.nickname} />
              </div>
              <div className="account-badges">
                <span className="badge badge-primary account-badge">Avatar de usuario</span>
                {esAnfitrion && <span className="badge badge-anfitrion">Anfitrión</span>}
                {esJugador && <span className="badge badge-jugador">Jugador</span>}
                {!esAnfitrion && !esJugador && <span className="badge badge-usuario">Usuario</span>}
                <DonorTitleBadge titulo={usuarioLogueado.tituloDonador} />
              </div>
            </div>

            <dl className="perfil-datos">
              <dt>Nombre</dt>
              <dd>{usuarioLogueado.nombreUsuario}</dd>
              <dt>Nickname</dt>
              <dd>@{usuarioLogueado.nickname}</dd>
              <dt>Imagen</dt>
              <dd>{usuarioLogueado.imagen || 'Sin imagen cargada'}</dd>
              <dt>Identificador</dt>
              <dd>#{id}</dd>
            </dl>
            <p className="perfil-nota">
              Si cambiás la contraseña se cierra la sesión y hay que volver a iniciarla.
            </p>
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => {
                setError('');
                setAviso('');
                setEditando(true);
              }}
            >
              Editar mis datos
            </button>
          </>
        )}
      </article>

      <article className="perfil-card">
        <h2>Títulos de Donador</h2>
        <p className="perfil-nota">
          Quienes hayan donado al proyecto pueden elegir una etiqueta adicional para presumir junto
          a su rol de Usuario o Anfitrión en el Dashboard y en su perfil.
        </p>

        <div className="perfil-titulo-actual">
          <span>Etiqueta activa:</span>
          {usuarioLogueado.tituloDonador ? (
            <DonorTitleBadge titulo={usuarioLogueado.tituloDonador} />
          ) : (
            <span className="badge badge-usuario">Sin título de donador</span>
          )}
        </div>

        {resumenDonador === null ? (
          <button
            type="button"
            className="btn-secondary"
            disabled={cargandoTitulos || busy}
            onClick={() => void cargarTitulosDonador()}
          >
            {cargandoTitulos ? 'Consultando títulos...' : 'Elegir / cambiar título de donador'}
          </button>
        ) : resumenDonador.titulosDisponibles.length === 0 ? (
          <p className="perfil-nota">
            Todavía no registrás donaciones aprobadas. Realizá tu primera donación desde la sección
            Donaciones para desbloquear títulos (Plebeyo, Mecenas, Artesano, Pícaro y Magnate).
          </p>
        ) : (
          <div className="perfil-titulos-selector">
            <p className="perfil-nota">
              Donaciones aprobadas: <strong>{resumenDonador.cantidadDonaciones}</strong> · Total
              donado: <strong>${resumenDonador.totalDonado.toLocaleString('es-AR')}</strong>
            </p>
            <div className="perfil-acciones">
              {resumenDonador.titulosDisponibles.map((titulo) => {
                const activo = usuarioLogueado.tituloDonador === titulo;
                return (
                  <button
                    key={titulo}
                    type="button"
                    className={activo ? 'btn-primary btn-small' : 'btn-secondary btn-small'}
                    disabled={busy || activo}
                    onClick={() => void aplicarTituloDonador(titulo)}
                  >
                    {activo ? `✓ ${titulo}` : titulo}
                  </button>
                );
              })}
              {usuarioLogueado.tituloDonador && (
                <button
                  type="button"
                  className="btn-secondary btn-small"
                  disabled={busy}
                  onClick={() => void aplicarTituloDonador(null)}
                >
                  Quitar título
                </button>
              )}
            </div>
          </div>
        )}
      </article>

      {perfiles.error && (
        <p className="perfil-error" role="alert">
          {perfiles.error}{' '}
          <button type="button" className="btn-secondary" onClick={perfiles.recargar}>
            Reintentar
          </button>
        </p>
      )}

      <article className="perfil-card">
        <h2>Jugador</h2>
        {perfilPendiente(esJugador, jugador) ? (
          perfiles.error ? (
            <p className="perfil-nota">No se pudo cargar este perfil.</p>
          ) : (
            <Loading message="Cargando perfil..." />
          )
        ) : jugador ? (
          <>
            <p>Estado: {jugador.estado ? 'Activo' : 'Inactivo'}</p>
            <p className="perfil-nota">
              Con el perfil de jugador podés crear personajes y participar en sesiones.
            </p>
            <div className="perfil-acciones">
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() =>
                  void ejecutar(
                    () => updatePlayer(id, { estado: !jugador.estado }),
                    jugador.estado
                      ? 'Perfil de jugador marcado como inactivo.'
                      : 'Perfil de jugador marcado como activo.',
                  )
                }
              >
                Cambiar estado
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={busy}
                onClick={() => {
                  setBajaPendiente({
                    texto:
                      '¿Eliminar el perfil de jugador? No se puede si tenés personajes creados.',
                    accion: () => deletePlayer(id),
                    mensajeOk: 'Perfil de jugador eliminado.',
                  });
                }}
              >
                Eliminar perfil de jugador
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Todavía no tenés perfil de jugador.</p>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                void ejecutar(
                  () => createPlayer({ idUsuario: id, estado: true }),
                  'Perfil de jugador creado.',
                )
              }
            >
              Crear perfil de jugador
            </button>
          </>
        )}
      </article>

      <article className="perfil-card">
        <h2>Anfitrión</h2>
        {perfilPendiente(esAnfitrion, anfitrion) ? (
          perfiles.error ? (
            <p className="perfil-nota">No se pudo cargar este perfil.</p>
          ) : (
            <Loading message="Cargando perfil..." />
          )
        ) : anfitrion ? (
          <>
            <p>
              Karma: {anfitrion.karma}. Partidas activas: {anfitrion.cantPartidasActuales}
            </p>
            <p className="perfil-nota">
              El karma y la cantidad de partidas activas los calcula el servidor a partir de las
              calificaciones y de las partidas abiertas: no se editan desde acá.
            </p>
            <button
              type="button"
              className="btn-danger"
              disabled={busy}
              onClick={() => {
                setBajaPendiente({
                  texto: '¿Eliminar el perfil de anfitrión? No se puede si tenés partidas creadas.',
                  accion: () => deleteHost(id),
                  mensajeOk: 'Perfil de anfitrión eliminado.',
                });
              }}
            >
              Eliminar perfil de anfitrión
            </button>
          </>
        ) : (
          <>
            <p>Todavía no tenés perfil de anfitrión.</p>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                void ejecutar(() => createHost({ idUsuario: id }), 'Perfil de anfitrión creado.')
              }
            >
              Crear perfil de anfitrión
            </button>
          </>
        )}
      </article>
    </section>
  );
}
