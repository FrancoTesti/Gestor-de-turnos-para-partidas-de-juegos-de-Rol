/**
 * CharacterFormPage — Rutas /characters/new y /characters/:id/edit.
 * Encapsula únicamente el estado del formulario de personajes con validación Zod por campo.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import type { Clase, Personaje } from '../interfaces';
import { useUser } from '../context/UserContext';
import { api } from '../services/api';
import { Loading } from '../components/ui/Loading';
import { NoticeModal } from '../components/ui';
import {
  createCharacter,
  getCharacterById,
  getCharacters,
  updateCharacter,
  type CreateCharacterData,
  type UpdateCharacterData,
} from '../services/character.service';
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

const personajeBaseSchema = z.object({
  nombreFicticio: z.string().trim().min(1, 'El nombre ficticio es obligatorio.'),
  raza: z.string().trim().min(1, 'La raza es obligatoria.'),
  idClase: z.number().int().positive('Seleccioná una clase.'),
});

type ErroresPersonaje = {
  nombreFicticio?: string;
  raza?: string;
  idClase?: string;
  idPartida?: string;
  contrasenaPartida?: string;
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export function CharacterFormPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const { usuarioLogueado } = useUser();
  const userId = usuarioLogueado?.idUsuario ?? 0;
  const esEdicion = Boolean(id);

  const [clases, setClases] = useState<Clase[]>([]);
  const [partidas, setPartidas] = useState<PartidaSimple[]>([]);
  const [personajes, setPersonajes] = useState<Personaje[]>([]);
  const [enEdicion, setEnEdicion] = useState<Personaje | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [nombreFicticio, setNombreFicticio] = useState('');
  const [raza, setRaza] = useState('');
  const [idClase, setIdClase] = useState<number | ''>('');
  const [idPartida, setIdPartida] = useState<number | ''>('');
  const [contrasenaPartida, setContrasenaPartida] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [erroresCampo, setErroresCampo] = useState<ErroresPersonaje>({});
  const [errorAviso, setErrorAviso] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      setCargando(true);
      setErrorCarga(null);
      try {
        const [clasesObtenidas, partidasObtenidas, personajesObtenidos, personajeObtenido] =
          await Promise.all([
            getClasses(),
            esEdicion ? Promise.resolve<PartidaSimple[]>([]) : api<PartidaSimple[]>('/partidas'),
            esEdicion ? Promise.resolve<Personaje[]>([]) : getCharacters(),
            id ? getCharacterById(Number(id)) : Promise.resolve(null),
          ]);
        if (!activo) return;
        setClases(clasesObtenidas);
        setPartidas(partidasObtenidas);
        setPersonajes(personajesObtenidos);
        if (personajeObtenido) {
          setEnEdicion(personajeObtenido);
          setNombreFicticio(personajeObtenido.nombreFicticio);
          setRaza(personajeObtenido.raza);
          setIdClase(personajeObtenido.idClase);
          setIdPartida(personajeObtenido.idPartida);
        } else {
          setIdClase(clasesObtenidas[0]?.idClase ?? '');
          setIdPartida(partidasObtenidas.filter((p) => p.estado === 'activa')[0]?.idPartida ?? '');
        }
      } catch (err) {
        if (activo) setErrorCarga(getErrorMessage(err));
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargar();
    return () => {
      activo = false;
    };
  }, [id, esEdicion]);

  const partidasActivas = partidas.filter((p) => p.estado === 'activa');
  const partidaSeleccionada = partidas.find((p) => p.idPartida === Number(idPartida));
  const requiereContrasena = !esEdicion && (partidaSeleccionada?.esPrivada ?? false);

  async function handleGuardar(event: React.FormEvent) {
    event.preventDefault();
    setErrorForm(null);
    setErroresCampo({});

    const schema = esEdicion
      ? personajeBaseSchema
      : personajeBaseSchema
          .extend({
            idPartida: z.number().int().positive('Seleccioná una partida.'),
            contrasenaPartida: z.string(),
          })
          .refine((datos) => !requiereContrasena || datos.contrasenaPartida.length > 0, {
            message: 'La partida es privada. Ingresá la contraseña.',
            path: ['contrasenaPartida'],
          });

    const validacion = schema.safeParse({
      nombreFicticio,
      raza,
      idClase: typeof idClase === 'number' ? idClase : 0,
      idPartida: typeof idPartida === 'number' ? idPartida : 0,
      contrasenaPartida,
    });

    if (!validacion.success) {
      const errs: ErroresPersonaje = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresPersonaje;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErroresCampo(errs);
      setErrorForm('Por favor, revisa los errores señalados en los campos.');
      return;
    }

    setGuardando(true);
    try {
      if (enEdicion) {
        const data: UpdateCharacterData = {
          nombreFicticio: validacion.data.nombreFicticio,
          raza: validacion.data.raza,
          idClase: validacion.data.idClase,
        };
        await updateCharacter(enEdicion.idPersonaje, data);
        navigate('/characters', { state: { mensaje: 'Personaje actualizado correctamente.' } });
      } else {
        const data: CreateCharacterData = {
          nombreFicticio: validacion.data.nombreFicticio,
          raza: validacion.data.raza,
          idClase: validacion.data.idClase,
          idUsuarioJugador: userId,
          idPartida: Number(idPartida),
          ...(contrasenaPartida ? { contrasenaPartida } : {}),
        };
        await createCharacter(data);
        navigate('/characters', {
          state: {
            mensaje: 'Personaje creado correctamente. El inventario inicial ya está disponible.',
          },
        });
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorForm(msg);
      setErrorAviso(msg);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="characters-page-s1">
      <header className="characters-page-s2">
        <div>
          <p className="characters-page-s3">Juego de Rol</p>
          <h1 className="characters-page-s4">Personajes</h1>
        </div>
      </header>

      {errorCarga && (
        <div role="alert" className="characters-page-s7">
          <span>{errorCarga}</span>
        </div>
      )}

      {cargando ? (
        <Loading message={esEdicion ? 'Cargando personaje...' : 'Cargando formulario...'} />
      ) : esEdicion && !enEdicion ? (
        <div>
          {!errorCarga && <p role="alert">No se encontró el personaje a editar.</p>}
          <button type="button" className="btn-secondary" onClick={() => navigate('/characters')}>
            Volver al listado
          </button>
        </div>
      ) : (
        <div className="characters-page-s9">
          <div className="characters-page-s10">
            <h2 className="characters-page-s11">
              {esEdicion ? 'Editar Personaje' : 'Crear Nuevo Personaje'}
            </h2>
          </div>
          {errorForm && (
            <p role="alert" className="characters-page-s13">
              {errorForm}
            </p>
          )}
          <form
            onSubmit={(event) => void handleGuardar(event)}
            noValidate
            className="characters-page-s14"
          >
            <label>
              Nombre ficticio *
              <input
                type="text"
                required
                placeholder="Ej: Thorin EscudoDeRoble"
                value={nombreFicticio}
                onChange={(e) => {
                  setNombreFicticio(e.target.value);
                  setErroresCampo((prev) => ({ ...prev, nombreFicticio: undefined }));
                }}
                disabled={guardando}
                className="characters-page-s15"
              />
              {erroresCampo.nombreFicticio && (
                <span className="campo-error">{erroresCampo.nombreFicticio}</span>
              )}
            </label>
            <label>
              Raza *
              <input
                type="text"
                required
                placeholder="Ej: Enano, Elfo, Humano..."
                value={raza}
                onChange={(e) => {
                  setRaza(e.target.value);
                  setErroresCampo((prev) => ({ ...prev, raza: undefined }));
                }}
                disabled={guardando}
                className="characters-page-s15"
              />
              {erroresCampo.raza && <span className="campo-error">{erroresCampo.raza}</span>}
            </label>
            <label>
              Clase de personaje *
              <select
                required
                value={idClase}
                onChange={(e) => {
                  setIdClase(e.target.value ? Number(e.target.value) : '');
                  setErroresCampo((prev) => ({ ...prev, idClase: undefined }));
                }}
                disabled={guardando}
                className="characters-page-s15"
              >
                <option value="">Seleccionar clase…</option>
                {clases.map((clase) => (
                  <option key={clase.idClase} value={clase.idClase}>
                    {clase.nombreClase}
                  </option>
                ))}
              </select>
              {erroresCampo.idClase && <span className="campo-error">{erroresCampo.idClase}</span>}
            </label>
            {!esEdicion && (
              <>
                <label>
                  Partida *
                  <select
                    required
                    value={idPartida}
                    onChange={(e) => {
                      setIdPartida(e.target.value ? Number(e.target.value) : '');
                      setContrasenaPartida('');
                      setErroresCampo((prev) => ({
                        ...prev,
                        idPartida: undefined,
                        contrasenaPartida: undefined,
                      }));
                    }}
                    disabled={guardando}
                    className="characters-page-s15"
                  >
                    <option value="">Seleccionar partida activa…</option>
                    {partidasActivas.map((p) => {
                      const ocupados = personajes.filter(
                        (pj) => pj.idPartida === p.idPartida,
                      ).length;
                      const disponibles = Math.max(0, p.limiteJugadores - ocupados);
                      return (
                        <option key={p.idPartida} value={p.idPartida}>
                          {p.nombre} (#{p.idPartida}) — {p.esPrivada ? 'Privada' : 'Pública'} —
                          Cupos: {disponibles}/{p.limiteJugadores} disponibles
                        </option>
                      );
                    })}
                  </select>
                  {erroresCampo.idPartida && (
                    <span className="campo-error">{erroresCampo.idPartida}</span>
                  )}
                </label>

                {partidaSeleccionada && (
                  <div className="characters-page-s16">
                    <p className="characters-page-s17">
                      <strong className="characters-page-s18">Partida:</strong>{' '}
                      {partidaSeleccionada.nombre} (#{partidaSeleccionada.idPartida})
                    </p>
                    <p className="characters-page-s17">
                      <strong className="characters-page-s18">Acceso:</strong>{' '}
                      {partidaSeleccionada.esPrivada
                        ? 'Privada (requiere contraseña)'
                        : 'Pública (acceso directo)'}
                    </p>
                    {(() => {
                      const ocupados = personajes.filter(
                        (pj) => pj.idPartida === partidaSeleccionada.idPartida,
                      ).length;
                      const disponibles = Math.max(
                        0,
                        partidaSeleccionada.limiteJugadores - ocupados,
                      );
                      return (
                        <p
                          className={`characters-page-cupos ${
                            disponibles > 0 ? 'text-success' : 'text-error'
                          }`}
                        >
                          <strong className="characters-page-s18">Cupos:</strong> {disponibles} de{' '}
                          {partidaSeleccionada.limiteJugadores} disponibles{' '}
                          {disponibles === 0 && '— ¡Partida llena!'}
                        </p>
                      );
                    })()}
                  </div>
                )}
              </>
            )}
            {requiereContrasena && (
              <label>
                Contraseña de la partida privada *
                <input
                  type="password"
                  required
                  placeholder="Ingresá la contraseña"
                  value={contrasenaPartida}
                  onChange={(e) => {
                    setContrasenaPartida(e.target.value);
                    setErroresCampo((prev) => ({ ...prev, contrasenaPartida: undefined }));
                  }}
                  disabled={guardando}
                  className="characters-page-s15"
                />
                {erroresCampo.contrasenaPartida && (
                  <span className="campo-error">{erroresCampo.contrasenaPartida}</span>
                )}
              </label>
            )}
            <div className="characters-page-s19">
              <button
                type="button"
                className="btn-secondary"
                disabled={guardando}
                onClick={() => navigate('/characters')}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-purple" disabled={guardando}>
                {guardando ? 'Guardando…' : esEdicion ? 'Actualizar' : 'Crear Personaje'}
              </button>
            </div>
          </form>
        </div>
      )}

      <NoticeModal mensaje={errorAviso} onClose={() => setErrorAviso(null)} />
    </section>
  );
}
