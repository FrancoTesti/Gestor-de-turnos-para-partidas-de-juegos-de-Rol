import React, { useEffect, useState } from 'react';
import { z } from 'zod';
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
import './SessionsPage.inline.css';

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

const MAX_INT = 2147483647;
const crearSesionSchema = z.object({
  idPartida: z.string().min(1, 'Debes seleccionar una partida para la sesión.'),
  numSesion: z.coerce
    .number({ error: 'El número de sesión debe ser un número entero mayor a 0.' })
    .min(1, 'El número de sesión debe ser un número entero mayor a 0.')
    .max(
      MAX_INT,
      'El número de sesión es demasiado grande. Debe ser un número entero entre 1 y 2.147.483.647.',
    )
    .int('El número de sesión debe ser un número entero mayor a 0.'),
  duracionSesion: z.coerce
    .number({
      error:
        'La duración de la sesión debe ser un número entero válido (máximo 2.147.483.647 minutos).',
    })
    .min(
      0,
      'La duración de la sesión debe ser un número entero válido (máximo 2.147.483.647 minutos).',
    )
    .max(
      MAX_INT,
      'La duración de la sesión debe ser un número entero válido (máximo 2.147.483.647 minutos).',
    )
    .int(
      'La duración de la sesión debe ser un número entero válido (máximo 2.147.483.647 minutos).',
    ),
});
type ErroresSesion = Partial<Record<keyof z.infer<typeof crearSesionSchema>, string>>;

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
  const [erroresCampo, setErroresCampo] = useState<ErroresSesion>({});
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
    setErroresCampo({});
    setAviso('');

    const validacion = crearSesionSchema.safeParse({
      idPartida: nuevaSesion.idPartida,
      numSesion: nuevaSesion.numSesion === '' ? NaN : Number(nuevaSesion.numSesion),
      duracionSesion: Number(nuevaSesion.duracionSesion),
    });

    if (!validacion.success) {
      const errs: ErroresSesion = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresSesion;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErroresCampo(errs);
      const primerMensaje =
        validacion.error.issues[0]?.message ?? 'Revisá los campos del formulario.';
      setErrorCrear(primerMensaje);
      setErrorAvisoModal(primerMensaje);
      return;
    }

    try {
      await createSession({
        idPartida: Number(validacion.data.idPartida),
        numSesion: validacion.data.numSesion,
        duracionSesion: validacion.data.duracionSesion,
      });
      recargar();
      setAviso('Sesión creada correctamente.');
      setNuevaSesion({ idPartida: '', numSesion: '', duracionSesion: 60 });
    } catch (err: unknown) {
      const msg = formatSessionError(getErrorMessage(err));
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
      <div className="sessions-page-s1">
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

      <div className="sessions-page-s2">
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
                    <td className="sessions-page-s3">
                      {partidas.find((p) => p.idPartida === s.idPartida)?.nombre ?? s.idPartida}
                    </td>
                    <td>#{s.numSesion}</td>
                    <td>{s.duracionSesion} min</td>
                    <td>
                      {misionRealizada ? (
                        <span className="sessions-page-s4" title={misionRealizada.descripcion}>
                          {misionRealizada.descripcion
                            ? misionRealizada.descripcion.length > 20
                              ? `${misionRealizada.descripcion.slice(0, 20)}…`
                              : misionRealizada.descripcion
                            : `Misión #${misionRealizada.numMision}`}
                        </span>
                      ) : (
                        <span className="sessions-page-s5">Sin misión</span>
                      )}
                    </td>
                    <td>
                      <span className="sessions-page-s6">
                        <CoinIcon size={14} /> {oroTotal} Monedas
                      </span>
                    </td>
                    <td>
                      <span className="sessions-page-s7">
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
          <div className="sessions-page-s8">
            <form onSubmit={(e) => void handleCrear(e)} className="app-form">
              <h3 className="sessions-page-s9">Crear Sesión</h3>
              <label>
                Partida:
                <select
                  required
                  value={nuevaSesion.idPartida}
                  onChange={(e) => {
                    setNuevaSesion({ ...nuevaSesion, idPartida: e.target.value });
                    setErroresCampo((prev) => ({ ...prev, idPartida: undefined }));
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
                {erroresCampo.idPartida && (
                  <span className="campo-error">{erroresCampo.idPartida}</span>
                )}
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
                    setErroresCampo((prev) => ({ ...prev, numSesion: undefined }));
                    setErrorCrear('');
                  }}
                />
                {erroresCampo.numSesion && (
                  <span className="campo-error">{erroresCampo.numSesion}</span>
                )}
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
                    setErroresCampo((prev) => ({ ...prev, duracionSesion: undefined }));
                    setErrorCrear('');
                  }}
                />
                {erroresCampo.duracionSesion && (
                  <span className="campo-error">{erroresCampo.duracionSesion}</span>
                )}
              </label>
              <button type="submit" className="btn-primary sessions-page-s10">
                Crear Sesión
              </button>
              {errorCrear && (
                <div className="sessions-page-s11">
                  <Alert type="warning" message={errorCrear} onClose={() => setErrorCrear('')} />
                </div>
              )}
            </form>
          </div>
        )}
      </div>

      {selected && (
        <div
          tabIndex={-1}
          className="usuario-modal-overlay sessions-page-s12"
          onClick={() => setSelected(null)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setSelected(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="usuario-modal-content sessions-page-s13"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sessions-page-s14">
              <div>
                <p className="sessions-page-s15">Ficha de Sesión</p>
                <h2 className="sessions-page-s16">Sesión #{selected.numSesion}</h2>
              </div>
              <button
                type="button"
                className="btn-secondary sessions-page-s17"
                onClick={() => setSelected(null)}
                aria-label="Cerrar"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div className="sessions-page-s18">
              <div className="sessions-page-s19">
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
                <div className="sessions-page-s20">
                  <h4 className="sessions-page-s21">Misiones y Recompensas</h4>
                  {misSes.map((m) => (
                    <div key={m.numMision} className="sessions-page-s22">
                      <div>
                        <strong>Misión #{m.numMision}:</strong> {m.descripcion || 'Sin descripción'}
                      </div>
                      <div className="sessions-page-s23">
                        <span>
                          Estado:{' '}
                          <strong className={m.estado ? 'text-success' : undefined}>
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
              <div className="sessions-page-s10">
                <h3 className="sessions-page-s24">Iniciar Sesión</h3>
                <p className="sessions-page-s25">Seleccioná los personajes que van a participar:</p>
                <div className="sessions-page-s26">
                  {personajes
                    .filter((p) => p.idPartida === selected.idPartida)
                    .map((p) => (
                      <label key={p.idPersonaje} className="sessions-page-s27">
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
                          <span className="sessions-page-s28">(Nivel {p.nivel})</span>
                        </span>
                      </label>
                    ))}
                  {personajes.filter((p) => p.idPartida === selected.idPartida).length === 0 && (
                    <p className="sessions-page-s29">No hay personajes anotados en esta partida.</p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-primary sessions-page-s30"
                  onClick={() => void handleIniciar()}
                >
                  Comenzar Sesión
                </button>
              </div>
            )}

            {/* ESTADO 1: EN CURSO */}
            {selected.estadoSesion === 1 && (
              <div className="sessions-page-s10">
                <h3 className="sessions-page-s31">Participantes en juego</h3>
                <ul className="sessions-page-s32">
                  {selected.participantes?.map((p) => (
                    <li key={p.idPersonaje} className="sessions-page-s33">
                      {p.nombre}
                    </li>
                  ))}
                </ul>
                {esHostDeSeleccionada && (
                  <div className="sessions-page-s34">
                    <p className="sessions-page-s35">
                      No podrás finalizar la sesión si aún tiene misiones pendientes.
                    </p>
                    <button
                      type="button"
                      className="btn-danger sessions-page-s36"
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
              <div className="sessions-page-s10">
                <h3 className="sessions-page-s31">Resumen de Recompensas</h3>
                <div className="sessions-page-s37">
                  <p className="sessions-page-s38">
                    <strong>Cada participante recibió:</strong>{' '}
                    <span className="sessions-page-s39">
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
                    <span className="sessions-page-s40">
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

                <h3 className="sessions-page-s41">Participantes del historial</h3>
                <ul className="sessions-page-s32">
                  {selected.participantes?.map((p) => (
                    <li key={p.idPersonaje} className="sessions-page-s33">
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
                    <div className="app-form sessions-page-s34">
                      <h3 className="sessions-page-s42">Calificar Anfitrión</h3>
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
                        className="btn-primary sessions-page-s43"
                        onClick={() => void handleCalificar()}
                      >
                        Enviar Calificación
                      </button>
                    </div>
                  )}
              </div>
            )}

            <div className="sessions-page-s44">
              <button
                type="button"
                className="btn-secondary sessions-page-s45"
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
