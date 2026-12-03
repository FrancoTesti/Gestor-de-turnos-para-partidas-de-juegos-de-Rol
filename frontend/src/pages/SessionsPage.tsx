import React, { useEffect, useState } from 'react';
import { useUser } from '../context/UserContext';
import { api } from '../services/api';
import type { Sesion, Partida, Personaje } from '../interfaces';
import {
  getSessions,
  getSession,
  createSession,
  playSession,
  finishSession,
  rateHost,
  type SessionDetailDTO,
} from '../services/session.service';
import { getMissions } from '../services/mission.service';
import type { Mision } from '../interfaces';
import { Alert } from '../components/ui/Alert';
import { Loading } from '../components/ui/Loading';
import { NoticeModal, CoinIcon, ZapIcon, CloseIcon } from '../components/ui';

function getErrorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'No se pudo completar la operación';
}

function formatSessionError(mensaje: string): string {
  if (
    /Too big/i.test(mensaje) ||
    /expected (number|int) to be <=/i.test(mensaje) ||
    /numSesion.*(demasiado grande|2147483647|9007199254740991)/i.test(mensaje)
  ) {
    return 'El número de sesión es demasiado grande. Debe ser un número entero entre 1 y 2.147.483.647.';
  }
  if (/duracionSesion.*(demasiado grande|Too big)/i.test(mensaje)) {
    return 'La duración de la sesión es demasiado grande (máximo 2.147.483.647 minutos).';
  }
  if (/Ese número de sesión ya existe/i.test(mensaje)) {
    return 'Ese número de sesión ya existe en esta partida. Elegí otro número.';
  }
  if (/La partida está finalizada/i.test(mensaje)) {
    return 'La partida seleccionada ya se encuentra finalizada.';
  }
  return mensaje;
}

export function SessionsPage() {
  const { usuarioLogueado, esAnfitrion: host, esJugador } = useUser();

  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [misiones, setMisiones] = useState<Mision[]>([]);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [personajes, setPersonajes] = useState<Personaje[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorAvisoModal, setErrorAvisoModal] = useState<string | null>(null);
  const [selected, setSelected] = useState<SessionDetailDTO | null>(null);
  const [aviso, setAviso] = useState('');
  const [errorCarga, setErrorCarga] = useState('');
  const [revision, setRevision] = useState(0);

  // estados de formularios
  const [nuevaSesion, setNuevaSesion] = useState({
    idPartida: '',
    numSesion: '',
    duracionSesion: 60,
  });
  const [errorCrear, setErrorCrear] = useState('');
  const [participantesIds, setParticipantesIds] = useState<number[]>([]);
  const [valorKarma, setValorKarma] = useState<1 | -1>(1);

  // La tabla necesita sesiones, partidas y misiones (columnas de misión, oro y XP).
  // Los personajes hacen falta de entrada solo para un jugador, porque definen qué
  // sesiones puede ver; para un anfitrión se piden recién al abrir un detalle.
  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const [ses, pts, mis, pjs] = await Promise.all([
          getSessions(),
          api<Partida[]>('/partidas'),
          getMissions(),
          esJugador ? api<Personaje[]>('/personajes') : null,
        ]);
        if (!activo) return;
        setSesiones(ses);
        setPartidas(pts);
        setMisiones(mis);
        if (pjs) setPersonajes(pjs);
      } catch (e: unknown) {
        if (activo) setErrorCarga(getErrorMessage(e));
      } finally {
        if (activo) setLoading(false);
      }
    };
    void cargar();
    return () => {
      activo = false;
    };
  }, [revision, esJugador]);

  function recargar() {
    setLoading(true);
    setErrorCrear('');
    setErrorAvisoModal(null);
    setErrorCarga('');
    setRevision((value) => value + 1);
  }

  const handleVerDetalle = async (idPartida: number, numSesion: number) => {
    try {
      // Los personajes se piden frescos en cada detalle: no hay caché que pueda quedar vieja.
      // Las misiones ya vienen de la carga de la página, que se repite tras cada cambio.
      const [detalle, pjs] = await Promise.all([
        getSession(idPartida, numSesion),
        api<Personaje[]>('/personajes'),
      ]);
      setSelected(detalle);
      setPersonajes(pjs);
      setParticipantesIds([]);
    } catch (e: unknown) {
      setErrorAvisoModal(getErrorMessage(e));
    }
  };

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorCrear('');
    setAviso('');

    if (!nuevaSesion.idPartida) {
      const msg = 'Debes seleccionar una partida para la sesión.';
      setErrorCrear(msg);
      setErrorAvisoModal(msg);
      return;
    }

    const numSesionNum = Number(nuevaSesion.numSesion);
    if (
      !nuevaSesion.numSesion ||
      isNaN(numSesionNum) ||
      !Number.isInteger(numSesionNum) ||
      numSesionNum <= 0
    ) {
      const msg = 'El número de sesión debe ser un número entero mayor a 0.';
      setErrorCrear(msg);
      setErrorAvisoModal(msg);
      return;
    }

    if (numSesionNum > 2147483647) {
      const msg =
        'El número de sesión es demasiado grande. Debe ser un número entero entre 1 y 2.147.483.647.';
      setErrorCrear(msg);
      setErrorAvisoModal(msg);
      return;
    }

    const duracionNum = Number(nuevaSesion.duracionSesion);
    if (
      isNaN(duracionNum) ||
      !Number.isInteger(duracionNum) ||
      duracionNum < 0 ||
      duracionNum > 2147483647
    ) {
      const msg =
        'La duración de la sesión debe ser un número entero válido (máximo 2.147.483.647 minutos).';
      setErrorCrear(msg);
      setErrorAvisoModal(msg);
      return;
    }

    try {
      await createSession({
        idPartida: Number(nuevaSesion.idPartida),
        numSesion: numSesionNum,
        duracionSesion: duracionNum,
      });
      recargar();
      setAviso('Sesión creada correctamente.');
      setNuevaSesion({ idPartida: '', numSesion: '', duracionSesion: 60 });
    } catch (e: unknown) {
      const msg = formatSessionError(getErrorMessage(e));
      setErrorCrear(msg);
      setErrorAvisoModal(msg);
    }
  };

  const handleIniciar = async () => {
    if (!selected) return;
    if (participantesIds.length === 0) {
      const msg = 'Debes seleccionar al menos un participante (personaje) para iniciar la sesión.';
      setErrorAvisoModal(msg);
      return;
    }
    try {
      await playSession(selected.idPartida, selected.numSesion, participantesIds);
      await handleVerDetalle(selected.idPartida, selected.numSesion);
      recargar();
      setAviso('Sesión iniciada con los participantes elegidos.');
    } catch (e: unknown) {
      setErrorAvisoModal(getErrorMessage(e));
    }
  };

  const handleFinalizar = async () => {
    if (!selected) return;
    try {
      await finishSession(selected.idPartida, selected.numSesion);
      await handleVerDetalle(selected.idPartida, selected.numSesion);
      recargar();
      setAviso('Sesión finalizada.');
    } catch (e: unknown) {
      setErrorAvisoModal(getErrorMessage(e));
    }
  };

  const handleCalificar = async () => {
    if (!selected) return;
    try {
      await rateHost(selected.idPartida, selected.numSesion, valorKarma);
      await handleVerDetalle(selected.idPartida, selected.numSesion);
      setAviso('Calificación enviada.');
    } catch (e: unknown) {
      setErrorAvisoModal(getErrorMessage(e));
    }
  };

  if (loading) return <Loading />;

  const userId = Number(usuarioLogueado?.idUsuario ?? 0);
  const esAnfitrionDePartida = (idPartida: number) => {
    if (!host) return false;
    const p = partidas.find((pt) => Number(pt.idPartida) === Number(idPartida));
    return p ? Number(p.idUsuarioAnfitrion) === userId : false;
  };
  const esHostDeSeleccionada = selected ? esAnfitrionDePartida(selected.idPartida) : false;
  // Un usuario ve las sesiones de las partidas que dirige y de aquellas donde juega un personaje suyo.
  const idsPartidasDondeJuega = new Set(
    personajes
      .filter((pj) => Number(pj.idUsuarioJugador) === userId)
      .map((pj) => Number(pj.idPartida)),
  );
  const idsPartidasDelUsuario = new Set(
    partidas
      .filter(
        (p) =>
          (host && Number(p.idUsuarioAnfitrion) === userId) ||
          (esJugador && idsPartidasDondeJuega.has(Number(p.idPartida))),
      )
      .map((p) => Number(p.idPartida)),
  );
  const sesionesVisibles = sesiones.filter((s) => idsPartidasDelUsuario.has(Number(s.idPartida)));

  return (
    <div className="module-page">
      <div style={{ marginBottom: '1.25rem' }}>
        <p className="app-eyebrow">Gestión de Turnos y Partidas</p>
        <h1>Gestión de Sesiones</h1>
      </div>

      {aviso && (
        <p role="status" className="mensaje-exito">
          {aviso}
        </p>
      )}
      {errorCarga && (
        <p role="alert">
          {errorCarga}{' '}
          <button type="button" className="btn-secondary btn-small" onClick={recargar}>
            Reintentar
          </button>
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
        <div className="tabla-scroll">
          <table className="app-table">
            <thead>
              <tr>
                <th>Partida</th>
                <th>Sesión</th>
                <th>Duración (min)</th>
                <th>Misión Realizada</th>
                <th>Oro por participante</th>
                <th>XP por participante</th>
                <th>Jugadores</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {sesionesVisibles.map((s) => {
                const misionesSesion = misiones.filter(
                  (m) => m.idPartida === s.idPartida && m.numSesion === s.numSesion,
                );
                const misionRealizada = misionesSesion.find((m) => m.estado);
                const oroTotal = misionesSesion.reduce(
                  (acc, m) => acc + (m.estado ? m.dineroOtorgadoAJugadores : 0),
                  0,
                );
                const xpTotal = misionesSesion.reduce(
                  (acc, m) => acc + (m.estado ? m.xpOtorgadoJugadores : 0),
                  0,
                );

                return (
                  <tr key={`${s.idPartida}-${s.numSesion}`}>
                    <td style={{ fontWeight: 600, color: 'var(--text-h)' }}>
                      {partidas.find((p) => p.idPartida === s.idPartida)?.nombre ?? s.idPartida}
                    </td>
                    <td>#{s.numSesion}</td>
                    <td>{s.duracionSesion} min</td>
                    <td>
                      {misionRealizada ? (
                        <span style={{ fontWeight: 500 }} title={misionRealizada.descripcion}>
                          {misionRealizada.descripcion
                            ? misionRealizada.descripcion.length > 20
                              ? `${misionRealizada.descripcion.slice(0, 20)}…`
                              : misionRealizada.descripcion
                            : `Misión #${misionRealizada.numMision}`}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          Sin misión
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        style={{
                          color: 'var(--success-text)',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                        }}
                      >
                        <CoinIcon size={14} /> {oroTotal} Monedas
                      </span>
                    </td>
                    <td>
                      <span
                        style={{
                          color: 'var(--accent-text)',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                        }}
                      >
                        <ZapIcon size={14} /> {xpTotal} XP
                      </span>
                    </td>
                    <td>{s.cantJugadores}</td>
                    <td>
                      {s.estadoSesion === 0 && (
                        <span className="badge badge-warning">Planificada</span>
                      )}
                      {s.estadoSesion === 1 && <span className="badge badge-info">En Curso</span>}
                      {s.estadoSesion === 2 && (
                        <span className="badge badge-success">Finalizada</span>
                      )}
                    </td>
                    <td>
                      <button
                        className="btn-secondary btn-small"
                        onClick={() => void handleVerDetalle(s.idPartida, s.numSesion)}
                      >
                        Ver detalle
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {host && (
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: '1.5rem',
              marginTop: '1.5rem',
              boxShadow: 'var(--shadow)',
            }}
          >
            <form onSubmit={(e) => void handleCrear(e)} className="app-form">
              <h3 style={{ marginTop: 0 }}>Crear Sesión</h3>
              <label>
                Partida:
                <select
                  required
                  value={nuevaSesion.idPartida}
                  onChange={(e) => {
                    setNuevaSesion({ ...nuevaSesion, idPartida: e.target.value });
                    setErrorCrear('');
                  }}
                >
                  <option value="">Seleccionar partida...</option>
                  {partidas
                    .filter((p) => p.idUsuarioAnfitrion === usuarioLogueado?.idUsuario)
                    .map((p) => (
                      <option key={p.idPartida} value={p.idPartida}>
                        {p.nombre}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Número Sesión:
                <input
                  type="number"
                  min="1"
                  max="2147483647"
                  required
                  value={nuevaSesion.numSesion}
                  onChange={(e) => {
                    setNuevaSesion({ ...nuevaSesion, numSesion: e.target.value });
                    setErrorCrear('');
                  }}
                />
              </label>
              <label>
                Duración (min):
                <input
                  type="number"
                  min="0"
                  max="2147483647"
                  required
                  value={nuevaSesion.duracionSesion}
                  onChange={(e) => {
                    setNuevaSesion({ ...nuevaSesion, duracionSesion: Number(e.target.value) });
                    setErrorCrear('');
                  }}
                />
              </label>
              <button type="submit" className="btn-primary" style={{ marginTop: '0.5rem' }}>
                Crear Sesión
              </button>
              {errorCrear && (
                <div style={{ marginTop: '1rem' }}>
                  <Alert type="warning" message={errorCrear} onClose={() => setErrorCrear('')} />
                </div>
              )}
            </form>
          </div>
        )}
      </div>

      {selected && (
        <div
          className="usuario-modal-overlay"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1.25rem',
            boxSizing: 'border-box',
          }}
        >
          <div
            className="usuario-modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '560px',
              width: '100%',
              padding: '1.75rem',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 45px rgba(0, 0, 0, 0.6)',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.25rem',
                borderBottom: '1px solid var(--border-subtle)',
                paddingBottom: '0.75rem',
              }}
            >
              <div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.8rem',
                    color: 'var(--accent)',
                    textTransform: 'uppercase',
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                  }}
                >
                  Ficha de Sesión
                </p>
                <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.4rem' }}>
                  Sesión #{selected.numSesion}
                </h2>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelected(null)}
                aria-label="Cerrar"
                style={{
                  padding: '0.4rem 0.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                }}
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div
              style={{
                background: 'var(--bg-card-secondary)',
                padding: '0.85rem 1rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                marginBottom: '1.25rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <span>
                  <strong>Partida:</strong>{' '}
                  {partidas.find((p) => p.idPartida === selected.idPartida)?.nombre ??
                    `#${selected.idPartida}`}
                </span>
                <span>
                  <strong>Estado: </strong>
                  {selected.estadoSesion === 0 && (
                    <span className="badge badge-warning">Planificada</span>
                  )}
                  {selected.estadoSesion === 1 && (
                    <span className="badge badge-info">En Curso</span>
                  )}
                  {selected.estadoSesion === 2 && (
                    <span className="badge badge-success">Finalizada</span>
                  )}
                </span>
              </div>
            </div>

            {/* Desglose de misiones de esta sesión */}
            {(() => {
              const misSes = misiones.filter(
                (m) => m.idPartida === selected.idPartida && m.numSesion === selected.numSesion,
              );
              return misSes.length > 0 ? (
                <div
                  style={{
                    marginBottom: '1.25rem',
                    background: 'var(--bg-card-secondary)',
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.95rem' }}>
                    Misiones y Recompensas
                  </h4>
                  {misSes.map((m) => (
                    <div
                      key={m.numMision}
                      style={{
                        marginBottom: '0.5rem',
                        paddingBottom: '0.5rem',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div>
                        <strong>Misión #{m.numMision}:</strong> {m.descripcion || 'Sin descripción'}
                      </div>
                      <div
                        style={{
                          fontSize: '0.85rem',
                          color: 'var(--text-muted)',
                          marginTop: '0.25rem',
                          display: 'flex',
                          gap: '1rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>
                          Estado:{' '}
                          <strong style={{ color: m.estado ? 'var(--success-text)' : 'inherit' }}>
                            {m.estado ? 'Completada' : 'Pendiente'}
                          </strong>
                        </span>
                        <span>
                          XP: <strong>{m.xpOtorgadoJugadores}</strong>
                        </span>
                        <span>
                          Oro: <strong>${m.dineroOtorgadoAJugadores}</strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null;
            })()}

            {/* ESTADO 0: planificada */}
            {selected.estadoSesion === 0 && esHostDeSeleccionada && (
              <div style={{ marginTop: '0.5rem' }}>
                <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.4rem 0' }}>Iniciar Sesión</h3>
                <p
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.875rem',
                    marginBottom: '0.65rem',
                  }}
                >
                  Seleccioná los personajes que van a participar:
                </p>
                <div
                  style={{
                    background: 'var(--bg-card-secondary)',
                    padding: '0.85rem 1rem',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    maxHeight: '180px',
                    overflowY: 'auto',
                  }}
                >
                  {personajes
                    .filter((p) => p.idPartida === selected.idPartida)
                    .map((p) => (
                      <label
                        key={p.idPersonaje}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.6rem',
                          margin: '0.4rem 0',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={participantesIds.includes(p.idPersonaje)}
                          onChange={(e) => {
                            if (e.target.checked)
                              setParticipantesIds([...participantesIds, p.idPersonaje]);
                            else
                              setParticipantesIds(
                                participantesIds.filter((id) => id !== p.idPersonaje),
                              );
                          }}
                        />
                        <span>
                          {p.nombreFicticio}{' '}
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            (Nivel {p.nivel})
                          </span>
                        </span>
                      </label>
                    ))}
                  {personajes.filter((p) => p.idPartida === selected.idPartida).length === 0 && (
                    <p style={{ color: 'var(--error-text)', margin: 0, fontSize: '0.9rem' }}>
                      No hay personajes anotados en esta partida.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => void handleIniciar()}
                  style={{ marginTop: '1rem', width: '100%' }}
                >
                  Comenzar Sesión
                </button>
              </div>
            )}

            {/* ESTADO 1: EN CURSO */}
            {selected.estadoSesion === 1 && (
              <div style={{ marginTop: '0.5rem' }}>
                <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.5rem 0' }}>
                  Participantes en juego
                </h3>
                <ul style={{ paddingLeft: '1.25rem', margin: '0.5rem 0' }}>
                  {selected.participantes?.map((p) => (
                    <li key={p.idPersonaje} style={{ margin: '0.25rem 0' }}>
                      {p.nombre}
                    </li>
                  ))}
                </ul>
                {esHostDeSeleccionada && (
                  <div
                    style={{
                      marginTop: '1.25rem',
                      paddingTop: '1rem',
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <p
                      style={{
                        color: 'var(--warning-text)',
                        fontSize: '0.85rem',
                        marginBottom: '0.75rem',
                      }}
                    >
                      No podrás finalizar la sesión si aún tiene misiones pendientes.
                    </p>
                    <button
                      type="button"
                      className="btn-danger"
                      style={{ width: '100%' }}
                      onClick={() => void handleFinalizar()}
                    >
                      Finalizar Sesión
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ESTADO 2: FINALIZADA */}
            {selected.estadoSesion === 2 && (
              <div style={{ marginTop: '0.5rem' }}>
                <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.5rem 0' }}>
                  Resumen de Recompensas
                </h3>
                <div
                  style={{
                    background: 'var(--bg-card-secondary)',
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    marginBottom: '1rem',
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <strong>Cada participante recibió:</strong>{' '}
                    <span
                      style={{
                        color: 'var(--success-text)',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <CoinIcon size={14} />
                      {misiones
                        .filter(
                          (m) =>
                            m.idPartida === selected.idPartida &&
                            m.numSesion === selected.numSesion &&
                            m.estado,
                        )
                        .reduce((acc, m) => acc + m.dineroOtorgadoAJugadores, 0)}{' '}
                      Monedas
                    </span>{' '}
                    y{' '}
                    <span
                      style={{
                        color: 'var(--accent-text)',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <ZapIcon size={14} />
                      {misiones
                        .filter(
                          (m) =>
                            m.idPartida === selected.idPartida &&
                            m.numSesion === selected.numSesion &&
                            m.estado,
                        )
                        .reduce((acc, m) => acc + m.xpOtorgadoJugadores, 0)}{' '}
                      XP
                    </span>
                  </p>
                </div>

                <h3 style={{ fontSize: '1.1rem', marginTop: '1rem', marginBottom: '0.5rem' }}>
                  Participantes del historial
                </h3>
                <ul style={{ paddingLeft: '1.25rem', margin: '0.5rem 0' }}>
                  {selected.participantes?.map((p) => (
                    <li key={p.idPersonaje} style={{ margin: '0.25rem 0' }}>
                      {p.nombre} {p.dioKarma ? '(Karma otorgado)' : ''}
                    </li>
                  ))}
                </ul>

                {/* Lógica para que un jugador participante pueda calificar 1 sola vez */}
                {!esHostDeSeleccionada &&
                  selected.participantes?.some((p) => {
                    const miPj = personajes.find((pj) => pj.idPersonaje === p.idPersonaje);
                    return miPj?.idUsuarioJugador === usuarioLogueado?.idUsuario && !p.dioKarma;
                  }) && (
                    <div
                      className="app-form"
                      style={{
                        marginTop: '1.25rem',
                        paddingTop: '1rem',
                        borderTop: '1px solid var(--border)',
                      }}
                    >
                      <h3 style={{ fontSize: '1.1rem', marginTop: 0 }}>Calificar Anfitrión</h3>
                      <label>
                        Experiencia con el anfitrión:
                        <select
                          value={valorKarma}
                          onChange={(e) => setValorKarma(Number(e.target.value) === -1 ? -1 : 1)}
                        >
                          <option value={1}>Buena experiencia (+1)</option>
                          <option value={-1}>Mala experiencia (-1)</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => void handleCalificar()}
                        style={{ marginTop: '0.5rem', width: '100%' }}
                      >
                        Enviar Calificación
                      </button>
                    </div>
                  )}
              </div>
            )}

            <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ minWidth: '110px' }}
                onClick={() => setSelected(null)}
              >
                Cerrar detalle
              </button>
            </div>
          </div>
        </div>
      )}

      <NoticeModal mensaje={errorAvisoModal} onClose={() => setErrorAvisoModal(null)} />
    </div>
  );
}
