/**
 * CharactersPage — Módulo Alejandro Ciesco
 * Listado y detalle de Personajes (/characters).
 * El formulario de alta y edición vive en su propia ruta/componente (CharacterFormPage).
 */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Clase, Personaje } from '../interfaces';
import { useUser } from '../context/UserContext';
import { api } from '../services/api';
import { CharacterDetail } from '../components/personajes/CharacterDetail';
import { CharacterList } from '../components/personajes/CharacterList';
import { Loading } from '../components/ui/Loading';
import { NoticeModal } from '../components/ui';
import { deleteCharacter, getCharacters } from '../services/character.service';
import { getClasses } from '../services/class.service';
import './CharactersPage.inline.css';

interface PartidaSimple {
  idPartida: number;
  nombre: string;
  estado: string;
  limiteJugadores: number;
  esPrivada: boolean;
  idUsuarioAnfitrion?: number;
}

interface CharactersLocationState {
  mensaje?: string;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

function stripEmojis(texto: string): string {
  return texto.replace(/^(?:⚠️|✅)\s*/u, '').trim();
}

export function CharactersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { usuarioLogueado, esJugador, esAnfitrion } = useUser();
  const userId = usuarioLogueado?.idUsuario ?? 0;
  const tieneAmbosRoles = esJugador && esAnfitrion;

  const estadoRuta = location.state as CharactersLocationState | null;

  // Modo activo según el rol (si tiene ambos roles, permite alternar)
  const [rolManual, setRolManual] = useState<'jugador' | 'anfitrion' | null>(null);
  const modoRol: 'jugador' | 'anfitrion' = tieneAmbosRoles
    ? (rolManual ?? (esJugador ? 'jugador' : 'anfitrion'))
    : esAnfitrion
      ? 'anfitrion'
      : 'jugador';

  // Navegabilidad Anfitrión: Partidas -> Jugadores -> Personajes
  const [partidaAnfitrionId, setPartidaAnfitrionId] = useState<number | ''>('');
  const [jugadorAnfitrionId, setJugadorAnfitrionId] = useState<number | ''>('');

  const [personajes, setPersonajes] = useState<Personaje[]>([]);
  const [clases, setClases] = useState<Clase[]>([]);
  const [partidas, setPartidas] = useState<PartidaSimple[]>([]);
  const [seleccionado, setSeleccionado] = useState<Personaje | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(estadoRuta?.mensaje ?? null);
  const [errorAviso, setErrorAviso] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  function cargar() {
    setCargando(true);
    setError(null);
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    let activo = true;
    const cargarDatos = async () => {
      try {
        const [personajesObtenidos, clasesObtenidas, partidasObtenidas] = await Promise.all([
          getCharacters(),
          getClasses(),
          api<PartidaSimple[]>('/partidas'),
        ]);
        if (activo) {
          setPersonajes(personajesObtenidos);
          setClases(clasesObtenidas);
          setPartidas(partidasObtenidas);
        }
      } catch (err) {
        if (activo) setError(getErrorMessage(err));
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargarDatos();
    return () => {
      activo = false;
    };
  }, [revision]);

  async function handleEliminar(idPersonaje: number) {
    setError(null);
    setMensaje(null);
    try {
      await deleteCharacter(idPersonaje);
      setPersonajes((prev) => prev.filter((personaje) => personaje.idPersonaje !== idPersonaje));
      if (seleccionado?.idPersonaje === idPersonaje) setSeleccionado(null);
      setMensaje('Personaje eliminado.');
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      setErrorAviso(msg);
    }
  }

  return (
    <section className="characters-page-s1">
      <header className="characters-page-s2">
        <div>
          <p className="characters-page-s3">Juego de Rol</p>
          <h1 className="characters-page-s4">Personajes</h1>
        </div>
        {esJugador && (
          <button type="button" className="btn-purple" onClick={() => navigate('/characters/new')}>
            + Crear Personaje
          </button>
        )}
      </header>

      {tieneAmbosRoles && (
        <div className="characters-page-s5">
          <button
            type="button"
            className={modoRol === 'jugador' ? 'btn-purple' : 'btn-secondary'}
            onClick={() => {
              setRolManual('jugador');
              setSeleccionado(null);
            }}
          >
            Mis Personajes (Rol Jugador)
          </button>
          <button
            type="button"
            className={modoRol === 'anfitrion' ? 'btn-purple' : 'btn-secondary'}
            onClick={() => {
              setRolManual('anfitrion');
              setSeleccionado(null);
            }}
          >
            Navegación de Partidas (Rol Anfitrión)
          </button>
        </div>
      )}

      {mensaje && !cargando && (
        <p role="status" className="characters-page-s6">
          {stripEmojis(mensaje)}
        </p>
      )}
      {error && (
        <div role="alert" className="characters-page-s7">
          <span>{stripEmojis(error)}</span>
          <button type="button" onClick={cargar} className="btn-secondary">
            Reintentar
          </button>
        </div>
      )}

      {cargando ? (
        <Loading message="Cargando personajes..." />
      ) : modoRol === 'anfitrion' && esAnfitrion ? (
        <div className="characters-page-s20">
          <div className="characters-page-s21">
            <h2 className="characters-page-s22">Navegabilidad de Anfitrión</h2>
            <p className="characters-page-s23">
              Navegación jerárquica: <strong>Anfitrión</strong> → <strong>Partidas</strong> →{' '}
              <strong>Jugadores</strong> → <strong>Personajes</strong>
            </p>

            <div className="characters-page-s24">
              <div>
                <label htmlFor="select-partida-anfitrion" className="characters-page-s25">
                  1. Seleccionar Partida
                </label>
                <select
                  id="select-partida-anfitrion"
                  aria-label="1. Seleccionar Partida"
                  value={partidaAnfitrionId}
                  onChange={(e) => {
                    const id = e.target.value ? Number(e.target.value) : '';
                    setPartidaAnfitrionId(id);
                    setJugadorAnfitrionId('');
                    setSeleccionado(null);
                  }}
                  className="characters-page-s26"
                >
                  <option value="">Seleccionar partida...</option>
                  {partidas
                    .filter((p) => !p.idUsuarioAnfitrion || p.idUsuarioAnfitrion === userId)
                    .map((p) => (
                      <option key={p.idPartida} value={p.idPartida}>
                        {p.nombre} (#{p.idPartida}) —{' '}
                        {p.estado === 'activa'
                          ? 'Activa'
                          : p.estado === 'finalizada'
                            ? 'Finalizada'
                            : p.estado}
                      </option>
                    ))}
                </select>
              </div>

              {partidaAnfitrionId !== '' && (
                <div>
                  <label htmlFor="select-jugador-anfitrion" className="characters-page-s25">
                    2. Seleccionar Jugador de la partida
                  </label>
                  {(() => {
                    const pjsDePartida = personajes.filter(
                      (p) => p.idPartida === Number(partidaAnfitrionId),
                    );
                    const idsJugadores = Array.from(
                      new Set(pjsDePartida.map((p) => p.idUsuarioJugador)),
                    );
                    if (idsJugadores.length === 0) {
                      return (
                        <p className="characters-page-s27">
                          No hay jugadores con personajes en esta partida.
                        </p>
                      );
                    }
                    return (
                      <select
                        id="select-jugador-anfitrion"
                        aria-label="2. Seleccionar Jugador de la partida"
                        value={jugadorAnfitrionId}
                        onChange={(e) => {
                          const id = e.target.value ? Number(e.target.value) : '';
                          setJugadorAnfitrionId(id);
                          setSeleccionado(null);
                        }}
                        className="characters-page-s26"
                      >
                        <option value="">Seleccionar jugador...</option>
                        {idsJugadores.map((idJug) => {
                          const pjsDelJugador = pjsDePartida.filter(
                            (p) => p.idUsuarioJugador === idJug,
                          );
                          const primerPj = pjsDelJugador[0];
                          const nombreJugador = primerPj?.jugadorNombre || `Jugador #${idJug}`;
                          return (
                            <option key={idJug} value={idJug}>
                              {nombreJugador} ({pjsDelJugador.length} personaje
                              {pjsDelJugador.length > 1 ? 's' : ''})
                            </option>
                          );
                        })}
                      </select>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>

          {partidaAnfitrionId !== '' && jugadorAnfitrionId !== '' ? (
            <div>
              <h3 className="characters-page-s28">
                3. Personajes del jugador seleccionado en esta partida
              </h3>
              <CharacterList
                personajes={personajes.filter(
                  (p) =>
                    p.idPartida === Number(partidaAnfitrionId) &&
                    p.idUsuarioJugador === Number(jugadorAnfitrionId),
                )}
                clases={clases}
                partidas={partidas}
                personajeSeleccionadoId={seleccionado?.idPersonaje}
                cargando={cargando}
                onSeleccionar={(p) => setSeleccionado(p)}
              />
            </div>
          ) : partidaAnfitrionId !== '' ? (
            <div className="characters-page-s29">
              <p className="characters-page-s30">
                Seleccioná un jugador de la partida arriba para navegar sus personajes.
              </p>
            </div>
          ) : (
            <div className="characters-page-s29">
              <p className="characters-page-s30">
                Seleccioná una de tus partidas arriba para ver sus jugadores y personajes.
              </p>
            </div>
          )}
        </div>
      ) : (
        <CharacterList
          personajes={personajes.filter((p) => p.idUsuarioJugador === userId)}
          clases={clases}
          partidas={partidas}
          personajeSeleccionadoId={seleccionado?.idPersonaje}
          cargando={cargando}
          onSeleccionar={(p) => setSeleccionado(p)}
          onEditar={
            esJugador
              ? (p) => {
                  if (p.idUsuarioJugador === userId) navigate(`/characters/${p.idPersonaje}/edit`);
                }
              : undefined
          }
          onEliminar={
            esJugador
              ? (id) => {
                  const p = personajes.find((x) => x.idPersonaje === id);
                  if (p && p.idUsuarioJugador === userId) void handleEliminar(id);
                }
              : undefined
          }
        />
      )}

      {seleccionado && (
        <aside className="characters-page-s31">
          <CharacterDetail
            personaje={seleccionado}
            clases={clases}
            partidas={partidas}
            onVolver={() => setSeleccionado(null)}
            onEditar={
              esJugador && seleccionado.idUsuarioJugador === userId
                ? (p) => navigate(`/characters/${p.idPersonaje}/edit`)
                : undefined
            }
          />
        </aside>
      )}

      <NoticeModal mensaje={errorAviso} onClose={() => setErrorAviso(null)} />
    </section>
  );
}
