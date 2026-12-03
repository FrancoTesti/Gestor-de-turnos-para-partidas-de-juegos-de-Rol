import React, { useEffect, useMemo, useState } from 'react';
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
  const [editando, setEditando] = useState(false);
  const [misionAEliminar, setMisionAEliminar] = useState<Mision | null>(null);

  const [selectedMision, setSelectedMision] = useState<Mision | null>(null);
  const [misionDetalleReparto, setMisionDetalleReparto] = useState<Mision | null>(null);
  // null = todavía cargando los participantes de la sesión de la misión abierta.
  const [participantes, setParticipantes] = useState<SessionParticipant[] | null>(null);

  useEffect(() => {
    let activo = true;
    Promise.all([
      getMissions(),
      api<Sesion[]>('/sesiones').catch(() => []),
      api<Partida[]>('/partidas').catch(() => []),
      api<Personaje[]>('/personajes').catch(() => []),
    ])
      .then(([mis, ses, pts, pjs]) => {
        if (activo) {
          setMisiones(mis);
          setSesiones(ses);
          setPartidas(pts);
          setPersonajes(pjs);
        }
      })
      .catch((e: unknown) => {
        if (activo) setErrorAvisoModal(getErrorMessage(e));
      })
      .finally(() => {
        if (activo) setLoading(false);
      });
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
    setAviso('');

    const idPartidaNum = Number(nuevaMision.idPartida);
    const numSesionNum = Number(nuevaMision.numSesion);

    if (
      !nuevaMision.idPartida ||
      !nuevaMision.numSesion ||
      !idPartidaNum ||
      !numSesionNum ||
      idPartidaNum <= 0 ||
      numSesionNum <= 0
    ) {
      const msg = 'Debes seleccionar una sesión en curso para crear la misión.';
      setErrorFormulario(msg);
      setErrorAvisoModal(msg);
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

    if (!nuevaMision.descripcion.trim()) {
      const msg = 'Debes ingresar una descripción para la misión.';
      setErrorFormulario(msg);
      setErrorAvisoModal(msg);
      return;
    }

    const dineroNum = Number(nuevaMision.dineroTotal);
    if (
      isNaN(dineroNum) ||
      !Number.isInteger(dineroNum) ||
      dineroNum < 0 ||
      dineroNum > 2147483647
    ) {
      const msg = 'El dinero total debe ser un valor entero positivo (máximo 2.147.483.647).';
      setErrorFormulario(msg);
      setErrorAvisoModal(msg);
      return;
    }

    const xpNum = Number(nuevaMision.xpTotal);
    if (isNaN(xpNum) || !Number.isInteger(xpNum) || xpNum < 0 || xpNum > 2147483647) {
      const msg = 'El XP total debe ser un valor entero positivo (máximo 2.147.483.647).';
      setErrorFormulario(msg);
      setErrorAvisoModal(msg);
      return;
    }

    try {
      if (editando) {
        await updateMission(idPartidaNum, numSesionNum, numMisionNum, {
          descripcion: nuevaMision.descripcion.trim(),
          dineroTotal: dineroNum,
          xpTotal: xpNum,
          asistenciaGrupoGrande: Number(nuevaMision.asistenciaGrupoGrande),
        });
      } else {
        await createMission({
          idPartida: idPartidaNum,
          numSesion: numSesionNum,
          descripcion: nuevaMision.descripcion.trim(),
          dineroTotal: dineroNum,
          xpTotal: xpNum,
          asistenciaGrupoGrande: Number(nuevaMision.asistenciaGrupoGrande),
        });
      }
      recargar();
      setAviso(editando ? 'Misión actualizada.' : 'Misión creada.');
      setNuevaMision(estadoInicialMision);
      setEditando(false);
    } catch (e: unknown) {
      const msg = formatMissionError(getErrorMessage(e));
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
      <div style={{ marginBottom: '1.25rem' }}>
        <p className="app-eyebrow">Objetivos y Recompensas</p>
        <h1>Gestión de Misiones</h1>
      </div>

      {aviso && (
        <p role="status" className="mensaje-exito">
          {aviso}
        </p>
      )}

      {/* Selector de Partida */}
      <div
        style={{
          display: 'flex',
          gap: '1rem',
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: '1.25rem',
          background: 'var(--bg-card)',
          padding: '0.85rem 1rem',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border)',
          boxSizing: 'border-box',
          width: '100%',
        }}
      >
        <label
          htmlFor="filtro-partida-misiones"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}
        >
          <span>Partida:</span>
        </label>
        <select
          id="filtro-partida-misiones"
          aria-label="Filtrar por Partida"
          value={filtroPartida}
          onChange={(e) => setFiltroPartida(e.target.value)}
          style={{
            padding: '0.45rem 0.75rem',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)',
            background: 'var(--bg-card-secondary)',
            color: 'var(--text-h)',
            maxWidth: '100%',
            boxSizing: 'border-box',
          }}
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
            className="btn-secondary"
            onClick={() => setFiltroPartida('')}
            style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
          >
            Mostrar todas las partidas
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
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
                    <td style={{ fontWeight: 600, color: 'var(--text-h)' }}>
                      {partidas.find((p) => p.idPartida === m.idPartida)?.nombre ||
                        `Partida #${m.idPartida}`}
                    </td>
                    <td>S{m.numSesion}</td>
                    <td>M{m.numMision}</td>
                    <td>{m.descripcion}</td>
                    <td style={{ fontWeight: 600 }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          color: 'var(--success-text)',
                        }}
                      >
                        <CoinIcon size={14} /> {m.dineroTotal}
                      </span>
                      <span
                        style={{ color: 'var(--text-muted)', margin: '0 0.35rem', fontWeight: 400 }}
                      >
                        |
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          color: 'var(--accent-text)',
                        }}
                      >
                        <ZapIcon size={14} /> {m.xpTotal} XP
                      </span>
                    </td>
                    <td>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: '0.35rem',
                        }}
                      >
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
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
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
            <form onSubmit={(e) => void handleCrearOActualizar(e)} className="app-form">
              <h3 style={{ marginTop: 0 }}>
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
              </label>
              <label>
                Descripción:
                <input
                  type="text"
                  required
                  value={nuevaMision.descripcion}
                  onChange={(e) => {
                    setNuevaMision({ ...nuevaMision, descripcion: e.target.value });
                    setErrorFormulario('');
                  }}
                />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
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
                      setErrorFormulario('');
                    }}
                  />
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
                      setErrorFormulario('');
                    }}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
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
                <div style={{ marginTop: '1rem' }}>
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
