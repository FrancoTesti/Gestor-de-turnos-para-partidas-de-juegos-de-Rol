import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import { Loading } from '../components/ui/Loading';
import { DonorTitleBadge } from '../components/donaciones/DonorTitleBadge';
import { useDirectorioUsuarios } from '../hooks/useDirectorioUsuarios';
import {
  OPCIONES_FILTRO_ROL,
  ordenarYFiltrarUsuarios,
  type FiltroRolUsuario,
} from '../utils/userRoles';
import './DashboardPage.inline.css';

export function DashboardPage() {
  const { usuarioLogueado, esJugador, esAnfitrion, cargandoSesion } = useUser();
  // El directorio se pide recién al mostrar el dashboard; el rol propio sale de la sesión.
  const { usuarios, jugadores, anfitriones, rolDe, cargando, error, recargar } =
    useDirectorioUsuarios();
  const [paginaActual, setPaginaActual] = useState(1);
  const [filtroRol, setFiltroRol] = useState<FiltroRolUsuario>('todos');
  const ITEMS_POR_PAGINA = 20;

  const usuariosOrdenadosYFiltrados = useMemo(
    () => ordenarYFiltrarUsuarios(usuarios, rolDe, filtroRol),
    [usuarios, rolDe, filtroRol],
  );

  if (cargandoSesion) {
    return (
      <div className="dashboard-page-s1">
        <Loading message="Cargando panel de control..." />
      </div>
    );
  }

  // Si no está logueado, redirige a login
  if (!usuarioLogueado) {
    return null;
  }

  const rol = esAnfitrion ? 'anfitrion' : esJugador ? 'jugador' : 'usuario';
  const numberFormatter = new Intl.NumberFormat('es-AR');
  // Mientras no hay datos reales no se muestra un 0 engañoso.
  const metrica = (valor: number) => (cargando || error ? '—' : numberFormatter.format(valor));

  const jugadoresValidos = jugadores.filter((j) =>
    usuarios.some((u) => u.idUsuario === j.idUsuario),
  );
  const anfitrionesValidos = anfitriones.filter((a) =>
    usuarios.some((u) => u.idUsuario === a.idUsuario),
  );

  const totalPaginas = Math.ceil(usuariosOrdenadosYFiltrados.length / ITEMS_POR_PAGINA) || 1;
  const paginaValida = Math.min(Math.max(1, paginaActual), totalPaginas);
  const inicio = (paginaValida - 1) * ITEMS_POR_PAGINA;
  const usuariosPaginados = usuariosOrdenadosYFiltrados.slice(inicio, inicio + ITEMS_POR_PAGINA);

  return (
    <div className="dashboard-page-s1">
      <header className="dashboard-page-s2">
        <p className="dashboard-page-s3">Centro de Control</p>
        <h2 className="dashboard-page-s4">Dashboard</h2>
      </header>

      {/* Bento Grid Principal */}
      <div className="bento-grid">
        {/* Celda 1 (8 cols): Sesión Activa e Identidad */}
        <div className="bento-card bento-col-8 dashboard-page-s5">
          <div className="dashboard-page-s6">
            <div>
              <span className="dashboard-page-s7">
                <span className="dashboard-page-s8"></span>
                Conexión activa
              </span>
              <h3 className="dashboard-page-s9">{usuarioLogueado.nickname}</h3>
              <p className="dashboard-page-s10">Panel de control de partidas y personajes</p>
            </div>
            <div className="dashboard-badges">
              <span className={`badge badge-${rol}`}>
                {rol === 'anfitrion' ? 'Anfitrión' : rol === 'jugador' ? 'Jugador' : 'Usuario'}
              </span>
              <DonorTitleBadge titulo={usuarioLogueado.tituloDonador} />
            </div>
          </div>

          <div className="dashboard-page-s11">
            <div className="dashboard-page-s12">
              <span className="dashboard-page-s13">ID Usuario: </span>
              <strong className="dashboard-page-s14">#{usuarioLogueado.idUsuario}</strong>
            </div>
            <div className="dashboard-page-s12">
              <span className="dashboard-page-s13">Rol actual: </span>
              <strong className="dashboard-page-s15">{rol}</strong>
            </div>
          </div>
        </div>

        {/* Celda 2 (4 cols): Accesos Rápidos */}
        <div className="bento-card bento-col-4 dashboard-page-s5">
          <div>
            <span className="dashboard-page-s16">Acciones Rápidas</span>
            <h3 className="dashboard-page-s17">Navegación</h3>
          </div>
          <div className="dashboard-page-s18">
            <Link to="/games" className="btn btn-secondary dashboard-page-shortcut">
              Partidas Activas
            </Link>
            <Link to="/characters" className="btn btn-secondary dashboard-page-shortcut">
              Mis Personajes
            </Link>
            <Link to="/classes" className="btn btn-secondary dashboard-page-shortcut">
              Catálogo de Clases
            </Link>
            <Link to="/donations" className="btn btn-secondary dashboard-page-shortcut">
              Donaciones
            </Link>
          </div>
        </div>

        {/* Celda 3 (4 cols): Métrica Usuarios */}
        <div className="bento-card bento-col-4 dashboard-page-s19">
          <strong className="dashboard-page-s20">Usuarios Totales</strong>
          <p className="tabular-nums dashboard-page-s21">{metrica(usuarios.length)}</p>
          <span className="dashboard-page-s22">Cuentas registradas</span>
        </div>

        {/* Celda 4 (4 cols): Métrica Jugadores */}
        <div className="bento-card bento-col-4 dashboard-page-s23">
          <strong className="dashboard-page-s24">Jugadores</strong>
          <p className="tabular-nums dashboard-page-s21">{metrica(jugadoresValidos.length)}</p>
          <span className="dashboard-page-s22">Perfiles de jugador activos</span>
        </div>

        {/* Celda 5 (4 cols): Métrica Anfitriones */}
        <div className="bento-card bento-col-4 dashboard-page-s25">
          <strong className="dashboard-page-s26">Anfitriones</strong>
          <p className="tabular-nums dashboard-page-s21">{metrica(anfitrionesValidos.length)}</p>
          <span className="dashboard-page-s22">Masters / Creadores de mesas</span>
        </div>

        {/* Celda 6 (12 cols): Directorio de Usuarios */}
        <div className="bento-card bento-col-12 dashboard-page-s27">
          <div className="dashboard-page-s28">
            <div>
              <h3 className="dashboard-page-s29">Directorio de usuarios registrados</h3>
              <span className="dashboard-page-s30">
                Máximo {ITEMS_POR_PAGINA} usuarios por página
              </span>
            </div>
            <div className="dashboard-page-s31">
              <div className="dashboard-role-filter" role="group" aria-label="Filtrar por rol">
                {OPCIONES_FILTRO_ROL.map(({ valor, etiqueta }) => (
                  <button
                    key={valor}
                    type="button"
                    className={
                      filtroRol === valor
                        ? 'btn btn-primary btn-small'
                        : 'btn btn-secondary btn-small'
                    }
                    aria-pressed={filtroRol === valor}
                    onClick={() => {
                      setFiltroRol(valor);
                      setPaginaActual(1);
                    }}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>
              <span className="tabular-nums dashboard-page-s32">
                Total: {usuariosOrdenadosYFiltrados.length}{' '}
                {usuariosOrdenadosYFiltrados.length === 1 ? 'usuario' : 'usuarios'}{' '}
                {totalPaginas > 1 ? `(Pág. ${paginaValida} de ${totalPaginas})` : ''}
              </span>
            </div>
          </div>

          {error ? (
            <div className="empty-state" role="alert">
              <p className="dashboard-page-s33">{error}</p>
              <button type="button" className="btn btn-secondary" onClick={recargar}>
                Reintentar
              </button>
            </div>
          ) : cargando ? (
            <Loading message="Cargando usuarios..." />
          ) : usuariosOrdenadosYFiltrados.length === 0 ? (
            <div className="empty-state">
              <p className="dashboard-page-s34">
                {filtroRol === 'todos'
                  ? 'No hay usuarios registrados aún.'
                  : 'No hay usuarios con el rol seleccionado.'}
              </p>
            </div>
          ) : (
            <div className="dashboard-page-s35">
              <ul className="dashboard-page-s36">
                {usuariosPaginados.map((u) => (
                  <li key={u.idUsuario} className="dashboard-page-s37">
                    <span className="truncate dashboard-page-s38" title={u.nickname}>
                      {u.nickname}
                    </span>
                    <div className="dashboard-badges">
                      <span className={`${`badge badge-${rolDe(u.idUsuario)}`} dashboard-page-s39`}>
                        {rolDe(u.idUsuario)}
                      </span>
                      <DonorTitleBadge titulo={u.tituloDonador} className="dashboard-page-s39" />
                    </div>
                  </li>
                ))}
              </ul>

              {totalPaginas > 1 && (
                <div className="dashboard-page-s40">
                  <button
                    type="button"
                    className="btn btn-secondary dashboard-page-s41"
                    onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
                    disabled={paginaValida === 1}
                  >
                    ← Anterior
                  </button>

                  <div className="dashboard-page-s42">
                    {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((num) => (
                      <button
                        key={num}
                        type="button"
                        className={`${num === paginaValida ? 'btn btn-primary' : 'btn btn-secondary'} dashboard-page-s43`}
                        onClick={() => setPaginaActual(num)}
                        aria-current={num === paginaValida ? 'page' : undefined}
                      >
                        {num}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary dashboard-page-s41"
                    onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
                    disabled={paginaValida === totalPaginas}
                  >
                    Siguiente →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
