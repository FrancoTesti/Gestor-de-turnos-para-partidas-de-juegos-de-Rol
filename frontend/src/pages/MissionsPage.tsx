import React, { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { useUser } from '../context/UserContext';
import { api } from '../services/api';
import type { Mision, Sesion, Partida, Personaje } from '../interfaces';
import {
  getMissions,
  createMission,
  updateMission,
  deleteMission,
  completeMission,
} from '../services/mission.service';
import { getSession } from '../services/session.service';
import type { SessionParticipant } from '../services/session.service';
import { Alert } from '../components/ui/Alert';
import { Loading } from '../components/ui/Loading';
import { Modal } from '../components/ui/Modal';
import { NoticeModal, CoinIcon, ZapIcon, CloseIcon } from '../components/ui';
import './MissionsPage.inline.css';

function getErrorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'No se pudo completar la operación';
}

function formatMissionError(mensaje: string): string {
  if (
    /(idPartida|numSesion).*Too small/i.test(mensaje) ||
    /(idPartida|numSesion).*>0/i.test(mensaje) ||
    /sesión.*(válida|curso)/i.test(mensaje)
  ) {
    return 'Debes seleccionar una sesión en curso para crear la misión.';
  }
  if (/numMision.*(Too big|demasiado grande|2147483647)/i.test(mensaje)) {
    return 'El número de misión es demasiado grande. Debe ser un número entero menor o igual a 2.147.483.647.';
  }
  if (/numMision.*(Too small|>0|mayor a 0)/i.test(mensaje)) {
    return 'El número de misión debe ser un número entero mayor a 0.';
  }
  if (/descripcion.*(Too small|required|vacía)/i.test(mensaje)) {
    return 'Debes ingresar una descripción para la misión.';
  }
  if (/(dineroTotal|xpTotal).*(Too big|demasiado grande)/i.test(mensaje)) {
    return 'El monto de recompensa es demasiado grande (máximo 2.147.483.647).';
  }
  if (/Ese número de misión ya existe/i.test(mensaje) || /ya existe/i.test(mensaje)) {
    return 'Ese número de misión ya existe en esta sesión. Elegí otro número de misión.';
  }
  if (/La sesión está finalizada/i.test(mensaje) || /finalizada/i.test(mensaje)) {
    return 'No se pueden crear ni modificar misiones en una sesión que ya fue finalizada.';
  }
  return mensaje;
}

const MAX_INT = 2147483647;
const misionSchema = z.object({
  sesion: z.string().min(1, 'Debes seleccionar una sesión en curso para crear la misión.'),
  descripcion: z.string().trim().min(1, 'Debes ingresar una descripción para la misión.'),
  dineroTotal: z.coerce
    .number({
      error: 'El dinero total debe ser un valor entero positivo (máximo 2.147.483.647).',
    })
    .int('El dinero total debe ser un valor entero positivo (máximo 2.147.483.647).')
    .min(0, 'El dinero total debe ser un valor entero positivo (máximo 2.147.483.647).')
    .max(MAX_INT, 'El dinero total debe ser un valor entero positivo (máximo 2.147.483.647).'),
  xpTotal: z.coerce
    .number({ error: 'El XP total debe ser un valor entero positivo (máximo 2.147.483.647).' })
    .int('El XP total debe ser un valor entero positivo (máximo 2.147.483.647).')
    .min(0, 'El XP total debe ser un valor entero positivo (máximo 2.147.483.647).')
    .max(MAX_INT, 'El XP total debe ser un valor entero positivo (máximo 2.147.483.647).'),
});
type ErroresMision = Partial<Record<keyof z.infer<typeof misionSchema>, string>>;

export function MissionsPage() {
  const { usuarioLogueado, rolDe } = useUser();
  const userId = usuarioLogueado?.idUsuario ?? 0;
  const host = rolDe(userId) === 'anfitrion';

  const [misiones, setMisiones] = useState<Mision[]>([]);
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [personajes, setPersonajes] = useState<Personaje[]>([]);
  const [filtroPartida, setFiltroPartida] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('partida') || '';
    }
    return '';
  });
  const [loading, setLoading] = useState(true);
  const [errorAvisoModal, setErrorAvisoModal] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [revision, setRevision] = useState(0);

  const estadoInicialMision = {
    idPartida: '',
    numSesion: '',
    numMision: '',
    descripcion: '',
    dineroTotal: 0,
    xpTotal: 0,
    asistenciaGrupoGrande: 0,
  };
  const [nuevaMision, setNuevaMision] = useState(estadoInicialMision);
  const [errorFormulario, setErrorFormulario] = useState('');
  const [erroresCampo, setErroresCampo] = useState<ErroresMision>({});
  const [editando, setEditando] = useState(false);
  const [misionAEliminar, setMisionAEliminar] = useState<Mision | null>(null);

  const [selectedMision, setSelectedMision] = useState<Mision | null>(null);
  const [misionDetalleReparto, setMisionDetalleReparto] = useState<Mision | null>(null);
  // null = todavía cargando los participantes de la sesión de la misión abierta.
  const [participantes, setParticipantes] = useState<SessionParticipant[] | null>(null);

  useEffect(() => {
    let activo = true;
    const cargarMisiones = async () => {
      const obtenerOpcional = async <T,>(ruta: string): Promise<T[]> => {
        try {
          return await api<T[]>(ruta);
        } catch {
          return [];
        }
      };
      try {
        const [mis, ses, pts, pjs] = await Promise.all([
          getMissions(),
          obtenerOpcional<Sesion>('/sesiones'),
          obtenerOpcional<Partida>('/partidas'),
          obtenerOpcional<Personaje>('/personajes'),
        ]);
        if (activo) {
          setMisiones(mis);
          setSesiones(ses);
          setPartidas(pts);
          setPersonajes(pjs);
        }
      } catch (err: unknown) {
        if (activo) setErrorAvisoModal(getErrorMessage(err));
      } finally {
        if (activo) setLoading(false);
      }
    };
    void cargarMisiones();
    return () => {
      activo = false;
    };
  }, [revision]);

  function recargar() {
    setLoading(true);
    setErrorFormulario('');
    setErrorAvisoModal(null);
    setRevision((value) => value + 1);
  }

  const handleCrearOActualizar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorFormulario('');
    setErroresCampo({});
    setAviso('');

    const idPartidaNum = Number(nuevaMision.idPartida);
    const numSesionNum = Number(nuevaMision.numSesion);
    const sesionValida =
      nuevaMision.idPartida && nuevaMision.numSesion && idPartidaNum > 0 && numSesionNum > 0
        ? `${idPartidaNum}-${numSesionNum}`
        : '';

    const validacion = misionSchema.safeParse({
      sesion: sesionValida,
      descripcion: nuevaMision.descripcion,
      dineroTotal: Number(nuevaMision.dineroTotal),
      xpTotal: Number(nuevaMision.xpTotal),
    });

    if (!validacion.success) {
      const errs: ErroresMision = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresMision;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErroresCampo(errs);
      const primerMensaje =
        validacion.error.issues[0]?.message ?? 'Revisá los campos del formulario.';
      setErrorFormulario(primerMensaje);
      setErrorAvisoModal(primerMensaje);
      return;
    }

    const numMisionNum = Number(nuevaMision.numMision);
    if (
      editando &&
      (!nuevaMision.numMision ||
        isNaN(numMisionNum) ||
        !Number.isInteger(numMisionNum) ||
        numMisionNum <= 0)
    ) {
      const msg = 'El número de misión debe ser un número entero mayor a 0.';
      setErrorFormulario(msg);
      setErrorAvisoModal(msg);
      return;
    }

    try {
      if (editando) {
        await updateMission(idPartidaNum, numSesionNum, numMisionNum, {
          descripcion: validacion.data.descripcion,
          dineroTotal: validacion.data.dineroTotal,
          xpTotal: validacion.data.xpTotal,
          asistenciaGrupoGrande: Number(nuevaMision.asistenciaGrupoGrande),
        });
      } else {
        await createMission({
          idPartida: idPartidaNum,
          numSesion: numSesionNum,
          descripcion: validacion.data.descripcion,
          dineroTotal: validacion.data.dineroTotal,
          xpTotal: validacion.data.xpTotal,
          asistenciaGrupoGrande: Number(nuevaMision.asistenciaGrupoGrande),
        });
      }
      recargar();
      setAviso(editando ? 'Misión actualizada.' : 'Misión creada.');
      setNuevaMision(estadoInicialMision);
      setEditando(false);
    } catch (err: unknown) {
      const msg = formatMissionError(getErrorMessage(err));
      setErrorFormulario(msg);
      setErrorAvisoModal(msg);
    }
  };

  const handleEditar = (m: Mision) => {
    setErrorFormulario('');
    setNuevaMision({
      idPartida: String(m.idPartida),
      numSesion: String(m.numSesion),
      numMision: String(m.numMision),
      descripcion: m.descripcion,
      dineroTotal: m.dineroTotal,
      xpTotal: m.xpTotal,
      asistenciaGrupoGrande: m.asistenciaGrupoGrande,
    });
    setEditando(true);
  };

  const handleEliminar = (m: Mision) => {
    setMisionAEliminar(m);
  };

  const confirmarEliminacion = async () => {
    if (!misionAEliminar) return;
    try {
      await deleteMission(
        misionAEliminar.idPartida,
        misionAEliminar.numSesion,
        misionAEliminar.numMision,
      );
      recargar();
      setAviso('Misión eliminada.');
    } catch (e: unknown) {
      setErrorAvisoModal(getErrorMessage(e));
    } finally {
      setMisionAEliminar(null);
    }
  };

  const cargarParticipantes = async (mision: Mision) => {
    setParticipantes(null);
    try {
      const sesionDetalle = await getSession(mision.idPartida, mision.numSesion);
      setParticipantes(sesionDetalle.participantes ?? []);
    } catch (e: unknown) {
      setParticipantes([]);
      setErrorAvisoModal(getErrorMessage(e));
    }
  };

  const handleSeleccionar = (mision: Mision) => {
    setSelectedMision(mision);
    void cargarParticipantes(mision);
  };

  const handleVerReparto = (mision: Mision) => {
    setMisionDetalleReparto(mision);
    void cargarParticipantes(mision);
  };

  const handleCompletar = async () => {
    if (!selectedMision) return;
    const mision = selectedMision;
    setSelectedMision(null);
    // Sin participantes no hay a quién repartir (el backend respondería 409).
    if (participantes?.length === 0) return;
    try {
      await completeMission(mision.idPartida, mision.numSesion, mision.numMision);
      recargar();
      setAviso('Misión completada y recompensas acreditadas.');
    } catch (e: unknown) {
      setErrorAvisoModal(getErrorMessage(e));
    }
  };

  const misPersonajes = useMemo(() => {
    return personajes.filter((p) => Number(p.idUsuarioJugador) === Number(userId));
  }, [personajes, userId]);

  const partidasDelUsuario = useMemo(() => {
    return partidas.filter((p) => {
      const esAnfitrion = Number(p.idUsuarioAnfitrion) === Number(userId);
      const tienePjEnPartida = misPersonajes.some(
        (pj) => Number(pj.idPartida) === Number(p.idPartida),
      );
      return esAnfitrion || tienePjEnPartida;
    });
  }, [partidas, userId, misPersonajes]);

  const misionesFiltradas = useMemo(() => {
    const idsPermitidos = new Set(partidasDelUsuario.map((p) => Number(p.idPartida)));
    const base =
      partidas.length > 0
        ? misiones.filter((m) => idsPermitidos.has(Number(m.idPartida)))
        : misiones;
    if (filtroPartida) {
      return base.filter((m) => String(m.idPartida) === String(filtroPartida));
    }
    return base;
  }, [misiones, filtroPartida, partidas.length, partidasDelUsuario]);

  const esAnfitrionDePartida = (idPartida: number) => {
    if (!host) return false;
    const p = partidas.find((pt) => Number(pt.idPartida) === Number(idPartida));
    return p ? Number(p.idUsuarioAnfitrion) === Number(userId) : true;
  };

  // Reparto derivado (igual que el backend): partes iguales enteras entre los participantes.
  const cantParticipantes = participantes?.length ?? 0;
  const sinParticipantes = participantes !== null && cantParticipantes === 0;
  const dineroPorParticipante =
    selectedMision && cantParticipantes > 0
      ? Math.floor(selectedMision.dineroTotal / cantParticipantes)
      : 0;
  const xpPorParticipante =
    selectedMision && cantParticipantes > 0
      ? Math.floor(selectedMision.xpTotal / cantParticipantes)
      : 0;

  if (loading) return <Loading />;

  return (
    <div className="module-page">
      <div className="missions-page-s1">
        <p className="app-eyebrow">Objetivos y Recompensas</p>
        <h1>Gestión de Misiones</h1>
      </div>

      {aviso && (
        <p role="status" className="mensaje-exito">
          {aviso}
        </p>
      )}

      {/* Selector de Partida */}
      <div className="missions-page-s2">
        <label htmlFor="filtro-partida-misiones" className="missions-page-s3">
          <span>Partida:</span>
        </label>
        <select
          id="filtro-partida-misiones"
          aria-label="Filtrar por Partida"
          value={filtroPartida}
          onChange={(e) => setFiltroPartida(e.target.value)}
          className="missions-page-s4"
        >
          <option value="">Todas mis partidas ({partidasDelUsuario.length})</option>
          {partidasDelUsuario.map((p) => (
            <option key={p.idPartida} value={String(p.idPartida)}>
              {p.nombre} (#{p.idPartida})
            </option>
          ))}
        </select>
        {filtroPartida && (
          <button
            type="button"
            className="btn-secondary missions-page-s5"
            onClick={() => setFiltroPartida('')}
          >
            Mostrar todas las partidas
          </button>
        )}
      </div>

      <div className="missions-page-s6">
        <div className="tabla-scroll">
          <table className="app-table">
            <thead>
              <tr>
                <th>Partida</th>
                <th>Sesión</th>
                <th>Misión</th>
                <th>Descripción</th>
                <th>Premio</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {misionesFiltradas.map((m) => {
                return (
                  <tr key={`${m.idPartida}-${m.numSesion}-${m.numMision}`}>
                    <td className="missions-page-s7">
                      {partidas.find((p) => p.idPartida === m.idPartida)?.nombre ||
                        `Partida #${m.idPartida}`}
                    </td>
                    <td>S{m.numSesion}</td>
                    <td>M{m.numMision}</td>
                    <td>{m.descripcion}</td>
                    <td className="missions-page-s8">
                      <span className="missions-page-s9">
                        <CoinIcon size={14} /> {m.dineroTotal}
                      </span>
                      <span className="missions-page-s10">|</span>
                      <span className="missions-page-s11">
                        <ZapIcon size={14} /> {m.xpTotal} XP
                      </span>
                    </td>
                    <td>
                      <div className="missions-page-s12">
                        {m.estado ? (
                          <span className="badge badge-success">Completada</span>
                        ) : (
                          <span className="badge badge-warning">Pendiente</span>
                        )}
                        {m.estado && (
                          <span
                            className="recompensa-chip"
                            title="Monto que recibió cada personaje participante de la sesión"
                          >
                            <span>Por participante:</span>
                            <span className="monto-oro">
                              <CoinIcon size={12} /> +${m.dineroOtorgadoAJugadores}
                            </span>
                            <span className="monto-separador">|</span>
                            <span className="monto-xp">
                              <ZapIcon size={12} /> +{m.xpOtorgadoJugadores} XP
                            </span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      {!m.estado && esAnfitrionDePartida(m.idPartida) && (
                        <div className="missions-page-s13">
                          <button
                            className="btn-primary btn-small"
                            onClick={() => handleSeleccionar(m)}
                          >
                            Completar
                          </button>
                          <button
                            className="btn-secondary btn-small"
                            onClick={() => handleEditar(m)}
                          >
                            Editar
                          </button>
                          <button
                            className="btn-danger btn-small"
                            onClick={() => void handleEliminar(m)}
                            aria-label="Eliminar misión"
                            title="Eliminar misión"
                          >
                            <CloseIcon size={13} />
                          </button>
                        </div>
                      )}
                      {m.estado && (
                        <button
                          type="button"
                          className="btn-secondary btn-small"
                          onClick={() => handleVerReparto(m)}
                        >
                          Ver reparto
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {host && (
          <div className="missions-page-s14">
            <form onSubmit={(e) => void handleCrearOActualizar(e)} className="app-form">
              <h3 className="missions-page-s15">
                {editando ? `Editar Misión #${nuevaMision.numMision}` : 'Crear Misión'}
              </h3>
              <label>
                Sesión en Curso:
                <select
                  required
                  disabled={editando}
                  value={
                    nuevaMision.idPartida && nuevaMision.numSesion
                      ? `${nuevaMision.idPartida}-${nuevaMision.numSesion}`
                      : ''
                  }
                  onChange={(e) => {
                    setErrorFormulario('');
                    setErroresCampo((prev) => ({ ...prev, sesion: undefined }));
                    if (!e.target.value) {
                      setNuevaMision({ ...nuevaMision, idPartida: '', numSesion: '' });
                    } else {
                      const [p, s] = e.target.value.split('-');
                      setNuevaMision({ ...nuevaMision, idPartida: p, numSesion: s });
                    }
                  }}
                >
                  <option value="">Seleccionar...</option>
                  {sesiones
                    .filter(
                      (s) =>
                        (s.estadoSesion === 1 || editando) && esAnfitrionDePartida(s.idPartida),
                    )
                    .map((s) => (
                      <option
                        key={`${s.idPartida}-${s.numSesion}`}
                        value={`${s.idPartida}-${s.numSesion}`}
                      >
                        Partida {partidas.find((p) => p.idPartida === s.idPartida)?.nombre} - S
                        {s.numSesion}
                      </option>
                    ))}
                </select>
                {erroresCampo.sesion && <span className="campo-error">{erroresCampo.sesion}</span>}
              </label>
              <label>
                Descripción:
                <input
                  type="text"
                  required
                  value={nuevaMision.descripcion}
                  onChange={(e) => {
                    setNuevaMision({ ...nuevaMision, descripcion: e.target.value });
                    setErroresCampo((prev) => ({ ...prev, descripcion: undefined }));
                    setErrorFormulario('');
                  }}
                />
                {erroresCampo.descripcion && (
                  <span className="campo-error">{erroresCampo.descripcion}</span>
                )}
              </label>
              <div className="missions-page-s16">
                <label>
                  Dinero Total:
                  <input
                    type="number"
                    min="0"
                    max="2147483647"
                    required
                    value={nuevaMision.dineroTotal}
                    onChange={(e) => {
                      setNuevaMision({ ...nuevaMision, dineroTotal: Number(e.target.value) });
                      setErroresCampo((prev) => ({ ...prev, dineroTotal: undefined }));
                      setErrorFormulario('');
                    }}
                  />
                  {erroresCampo.dineroTotal && (
                    <span className="campo-error">{erroresCampo.dineroTotal}</span>
                  )}
                </label>
                <label>
                  XP Total:
                  <input
                    type="number"
                    min="0"
                    max="2147483647"
                    required
                    value={nuevaMision.xpTotal}
                    onChange={(e) => {
                      setNuevaMision({ ...nuevaMision, xpTotal: Number(e.target.value) });
                      setErroresCampo((prev) => ({ ...prev, xpTotal: undefined }));
                      setErrorFormulario('');
                    }}
                  />
                  {erroresCampo.xpTotal && (
                    <span className="campo-error">{erroresCampo.xpTotal}</span>
                  )}
                </label>
              </div>
              <div className="missions-page-s17">
                <button type="submit" className="btn-primary">
                  {editando ? 'Guardar Cambios' : 'Crear Misión'}
                </button>
                {editando && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setEditando(false);
                      setNuevaMision(estadoInicialMision);
                      setErrorFormulario('');
                    }}
                  >
                    Cancelar
                  </button>
                )}
              </div>
              {errorFormulario && (
                <div className="missions-page-s18">
                  <Alert
                    type="warning"
                    message={errorFormulario}
                    onClose={() => setErrorFormulario('')}
                  />
                </div>
              )}
            </form>
          </div>
        )}
      </div>

      <Modal
        isOpen={selectedMision !== null}
        title={`Completar misión #${selectedMision?.numMision ?? ''}`}
        confirmText={sinParticipantes ? 'Entendido' : 'Completar misión'}
        type={sinParticipantes ? 'info' : 'confirm'}
        onConfirm={() => void handleCompletar()}
        onCancel={() => setSelectedMision(null)}
      >
        {selectedMision && (
          <>
            <p>
              La recompensa total ({selectedMision.dineroTotal} de oro y {selectedMision.xpTotal}{' '}
              XP) se reparte en partes iguales entre los participantes de la sesión.
            </p>
            {participantes === null && <p>Cargando participantes…</p>}
            {sinParticipantes && (
              <Alert
                type="warning"
                message="La sesión no tiene participantes: no se puede completar la misión."
              />
            )}
            {cantParticipantes > 0 && (
              <>
                <p>
                  <strong>
                    Cada uno recibe {dineroPorParticipante} de oro y {xpPorParticipante} de XP
                  </strong>{' '}
                  ({cantParticipantes} {cantParticipantes === 1 ? 'participante' : 'participantes'}
                  ).
                </p>
                <ul className="reparto-lista">
                  {participantes?.map((p) => (
                    <li key={p.idPersonaje} className="reparto-fila">
                      {p.nombre}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </Modal>

      <Modal
        isOpen={misionDetalleReparto !== null}
        title={`Reparto de la misión #${misionDetalleReparto?.numMision ?? ''} (S${misionDetalleReparto?.numSesion ?? ''})`}
        message={misionDetalleReparto?.descripcion}
        confirmText="Cerrar"
        type="info"
        onConfirm={() => setMisionDetalleReparto(null)}
        onCancel={() => setMisionDetalleReparto(null)}
      >
        {misionDetalleReparto && (
          <>
            <p>
              Cada participante recibió{' '}
              <strong>
                {misionDetalleReparto.dineroOtorgadoAJugadores} de oro y{' '}
                {misionDetalleReparto.xpOtorgadoJugadores} de XP
              </strong>
              .
            </p>
            {participantes === null && <p>Cargando participantes…</p>}
            <ul className="reparto-lista">
              {participantes?.map((p) => {
                const esMio = personajes.some(
                  (pj) =>
                    Number(pj.idPersonaje) === Number(p.idPersonaje) &&
                    Number(pj.idUsuarioJugador) === Number(userId),
                );
                return (
                  <li
                    key={p.idPersonaje}
                    className={esMio ? 'reparto-fila reparto-fila-propia' : 'reparto-fila'}
                  >
                    <span>
                      {p.nombre}
                      {esMio && ' (Tu personaje)'}
                    </span>
                    <span className="reparto-montos">
                      <span className="monto-oro">
                        <CoinIcon size={14} /> +${misionDetalleReparto.dineroOtorgadoAJugadores}
                      </span>
                      <span className="monto-separador">|</span>
                      <span className="monto-xp">
                        <ZapIcon size={14} /> +{misionDetalleReparto.xpOtorgadoJugadores} XP
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Modal>

      <Modal
        isOpen={misionAEliminar !== null}
        title="Eliminar misión"
        message={`¿Seguro que deseas eliminar la misión ${misionAEliminar?.numMision}?`}
        onConfirm={() => void confirmarEliminacion()}
        onCancel={() => setMisionAEliminar(null)}
        type="confirm"
      />

      <NoticeModal mensaje={errorAvisoModal} onClose={() => setErrorAvisoModal(null)} />
    </div>
  );
}
