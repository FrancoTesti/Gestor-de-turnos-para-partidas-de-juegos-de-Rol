import { Link, useInRouterContext } from 'react-router-dom';
import type { Personaje, Clase, Partida, BaseDetailProps } from '../../interfaces';
import { CoinIcon, UserIcon, SwordsIcon, ShieldIcon, PackageIcon } from '../ui/Icons';
import './characters.css';
import './CharacterDetail.inline.css';

export interface CharacterDetailProps extends BaseDetailProps<Personaje> {
  personaje: Personaje | null;
  clases?: Clase[];
  partidas?: Pick<Partida, 'idPartida' | 'nombre'>[];
}

export function CharacterDetail({
  personaje,
  clases = [],
  partidas = [],
  onVolver,
  onCerrar,
  onEditar,
}: CharacterDetailProps) {
  const inRouter = useInRouterContext();
  const volver = onVolver || onCerrar;

  if (!personaje) {
    return (
      <div className="personaje-form">
        <p>No se ha seleccionado ningún personaje.</p>
        {volver && (
          <button type="button" className="btn-secondary" onClick={volver}>
            Volver al listado
          </button>
        )}
      </div>
    );
  }

  const nombreClase =
    personaje.claseNombre ||
    clases.find((c) => c.idClase === personaje.idClase)?.nombreClase ||
    `Clase #${personaje.idClase}`;

  const jugadorNombre = personaje.jugadorNombre || `Jugador #${personaje.idUsuarioJugador}`;
  const partidaNombre =
    personaje.partidaNombre ||
    partidas.find((pt) => pt.idPartida === personaje.idPartida)?.nombre ||
    `Partida #${personaje.idPartida}`;

  return (
    <div className="personaje-form">
      <div className="entity-header">
        <h2>Ficha de Personaje #{personaje.idPersonaje}</h2>
        {volver && (
          <button type="button" className="btn-secondary" onClick={volver}>
            ← Volver
          </button>
        )}
      </div>

      <div className="character-detail-s1">
        <div className="personaje-top">
          <h3 className="character-detail-s2">{personaje.nombreFicticio}</h3>
          <span className="personaje-badge-id">ID: #{personaje.idPersonaje}</span>
        </div>

        <div className="personaje-clase-raza character-detail-s3">
          {personaje.raza} • {nombreClase}
        </div>

        <div className="personaje-stats character-detail-s4">
          <div className="stat-item">
            <span className="stat-val character-detail-s5">{personaje.nivel}</span>
            <span className="stat-lbl">Nivel actual</span>
          </div>
          <div className="stat-item">
            <span className="stat-val character-detail-s5">{personaje.xp}</span>
            <span className="stat-lbl">Puntos XP</span>
          </div>
          <div className="stat-item">
            <span className="stat-val character-detail-s6">
              <CoinIcon size={18} className="icon--coin" /> {personaje.dinero}
            </span>
            <span className="stat-lbl">Dinero en oro</span>
          </div>
        </div>

        <div className="character-detail-s7">
          <p className="character-detail-s8">
            <UserIcon size={16} />{' '}
            <span>
              <strong>Jugador Propietario:</strong> {jugadorNombre} (ID Usuario: #
              {personaje.idUsuarioJugador})
            </span>
          </p>
          <p className="character-detail-s8">
            <SwordsIcon size={16} />{' '}
            <span>
              <strong>Partida Actual:</strong> {partidaNombre} (ID Partida: #{personaje.idPartida})
            </span>
          </p>
          <p className="character-detail-s8">
            <ShieldIcon size={16} />{' '}
            <span>
              <strong>Clase de Personaje:</strong> {nombreClase} (ID Clase: #{personaje.idClase})
            </span>
          </p>
        </div>
      </div>

      <div className="personaje-acciones character-detail-s9">
        {inRouter ? (
          <Link
            to={`/inventory?personaje=${encodeURIComponent(personaje.nombreFicticio)}`}
            className="btn btn-emerald btn-link-reset"
          >
            <PackageIcon size={16} /> Ver inventarios
          </Link>
        ) : (
          <a
            href={`/inventory?personaje=${encodeURIComponent(personaje.nombreFicticio)}`}
            className="btn btn-emerald character-detail-s10"
          >
            <PackageIcon size={16} /> Ver inventarios
          </a>
        )}
        {onEditar && (
          <button type="button" className="btn-purple" onClick={() => onEditar(personaje)}>
            Editar este Personaje
          </button>
        )}
      </div>
    </div>
  );
}
