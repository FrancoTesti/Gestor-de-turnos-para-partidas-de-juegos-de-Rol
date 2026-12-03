import { useState, useEffect, type MouseEvent } from 'react';
import type { Personaje, Clase, Partida } from '../../interfaces';
import { Loading } from '../ui/Loading';
import { Modal } from '../ui/Modal';
import { CoinIcon, UserIcon, SwordsIcon, PlusIcon } from '../ui/Icons';
import './characters.css';

export interface CharacterListProps {
  personajes: Personaje[];
  clases: Clase[];
  partidas?: Pick<Partida, 'idPartida' | 'nombre'>[];
  personajeSeleccionadoId?: number | null;
  onSeleccionar?: (personaje: Personaje | null) => void;
  onEditar?: (personaje: Personaje) => void;
  onEliminar?: (idPersonaje: number) => void;
  onNuevo?: () => void;
  cargando?: boolean;
}

export function CharacterList({
  personajes,
  clases,
  partidas = [],
  personajeSeleccionadoId,
  onSeleccionar,
  onEditar,
  onEliminar,
  onNuevo,
  cargando = false,
}: CharacterListProps) {
  const [filtroClase, setFiltroClase] = useState<number | 'todas'>('todas');
  const [personajeAEliminar, setPersonajeAEliminar] = useState<number | null>(null);

  const personajesFiltrados =
    filtroClase === 'todas' ? personajes : personajes.filter((p) => p.idClase === filtroClase);

  useEffect(() => {
    if (
      personajeSeleccionadoId &&
      !personajesFiltrados.some((p) => p.idPersonaje === personajeSeleccionadoId)
    ) {
      onSeleccionar?.(null);
    }
  }, [personajeSeleccionadoId, personajesFiltrados, onSeleccionar]);

  function handleEdit(event: MouseEvent<HTMLButtonElement>, personaje: Personaje) {
    event.stopPropagation();
    onEditar?.(personaje);
  }

  function handleDelete(event: MouseEvent<HTMLButtonElement>, idPersonaje: number) {
    event.stopPropagation();
    setPersonajeAEliminar(idPersonaje);
  }

  function getClassName(idClase: number): string {
    const clase = clases.find((c) => c.idClase === idClase);
    return clase ? clase.nombreClase : `Clase #${idClase}`;
  }

  function getMatchName(idPartida: number): string {
    const pt = partidas.find((x) => x.idPartida === idPartida);
    return pt ? pt.nombre : `Partida #${idPartida}`;
  }

  if (cargando) {
    return (
      <section className="personaje-container">
        <div className="entity-header">
          <h2>Personajes de Juego</h2>
        </div>
        <Loading message="Cargando personajes..." />
      </section>
    );
  }

  return (
    <section className="personaje-container">
      <header className="entity-header">
        <div>
          <h2>Personajes de Juego ({personajesFiltrados.length})</h2>
        </div>

        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <div className="personaje-filtros">
            <label htmlFor="filtroClase">Filtrar por Clase:</label>
            <select
              id="filtroClase"
              value={filtroClase}
              onChange={(e) => {
                const val = e.target.value;
                setFiltroClase(val === 'todas' ? 'todas' : Number(val));
              }}
            >
              <option value="todas">Todas las clases</option>
              {clases.map((c) => (
                <option key={c.idClase} value={c.idClase}>
                  {c.nombreClase}
                </option>
              ))}
            </select>
            {filtroClase !== 'todas' && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '0.3rem 0.6rem', fontSize: '0.85rem' }}
                onClick={() => setFiltroClase('todas')}
              >
                Limpiar filtro
              </button>
            )}
          </div>

          {onNuevo && (
            <button
              type="button"
              className="btn-purple"
              onClick={onNuevo}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <PlusIcon size={15} /> Crear Personaje
            </button>
          )}
        </div>
      </header>

      {personajesFiltrados.length === 0 ? (
        <div className="lista-vacia">
          <p>
            {filtroClase === 'todas'
              ? 'No hay personajes registrados en el sistema.'
              : 'No hay personajes creados con la clase seleccionada.'}
          </p>
        </div>
      ) : (
        <div className="personaje-grid">
          {personajesFiltrados.map((p) => {
            const esSeleccionado = personajeSeleccionadoId === p.idPersonaje;
            const nombreClase = p.claseNombre || getClassName(p.idClase);
            const jugadorNombre = p.jugadorNombre || `Jugador #${p.idUsuarioJugador}`;
            const nombrePartida = p.partidaNombre || getMatchName(p.idPartida);

            return (
              <div
                key={p.idPersonaje}
                className={`personaje-card ${esSeleccionado ? 'seleccionado' : ''}`}
                onClick={() => onSeleccionar?.(esSeleccionado ? null : p)}
              >
                <div>
                  <div className="personaje-top">
                    <h3 className="personaje-nombre">{p.nombreFicticio}</h3>
                    <span className="personaje-badge-id">ID: #{p.idPersonaje}</span>
                  </div>

                  <div className="personaje-clase-raza">
                    {p.raza} • {nombreClase}
                  </div>

                  <div className="personaje-stats">
                    <div className="stat-item">
                      <span className="stat-val">{p.nivel}</span>
                      <span className="stat-lbl">Nivel</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-val">{p.xp}</span>
                      <span className="stat-lbl">XP</span>
                    </div>
                    <div className="stat-item">
                      <span
                        className="stat-val"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.25rem',
                        }}
                      >
                        <CoinIcon size={16} style={{ color: '#f59e0b', flexShrink: 0 }} />{' '}
                        {p.dinero}
                      </span>
                      <span className="stat-lbl">Dinero</span>
                    </div>
                  </div>

                  <div className="personaje-meta">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        marginBottom: '0.25rem',
                      }}
                    >
                      <UserIcon size={14} />{' '}
                      <span>
                        <strong>Jugador:</strong> {jugadorNombre}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <SwordsIcon size={14} />{' '}
                      <span>
                        <strong>Partida:</strong> {nombrePartida}{' '}
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                          (#{p.idPartida})
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                {(onEditar || onEliminar) && (
                  <div className="personaje-acciones">
                    {onEditar && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={(event) => handleEdit(event, p)}
                      >
                        Editar
                      </button>
                    )}
                    {onEliminar && (
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={(event) => handleDelete(event, p.idPersonaje)}
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={personajeAEliminar !== null}
        title="Eliminar Personaje"
        message="¿Está seguro de eliminar este personaje?"
        confirmText="Eliminar"
        onConfirm={() => {
          if (personajeAEliminar !== null) onEliminar?.(personajeAEliminar);
          setPersonajeAEliminar(null);
        }}
        onCancel={() => setPersonajeAEliminar(null)}
      />
    </section>
  );
}
