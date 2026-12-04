/**
 * ShopsPage — Módulo Octavio Gudiño
 * Listado, filtros y catálogo de Tiendas (/stores).
 * El formulario de alta y edición vive en su propia ruta/componente (ShopFormPage).
 */
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Clase, Partida, Personaje, Tienda } from '../interfaces';
import { useUser } from '../context/UserContext';
import { api } from '../services/api';
import { Loading } from '../components/ui/Loading';
import { Modal, NoticeModal, CoinIcon, CloseIcon } from '../components/ui';
import { getClasses } from '../services/class.service';
import { deleteShop, getShops } from '../services/shop.service';
import { getItems, type ItemPublic } from '../services/item.service';
import './ShopsPage.inline.css';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

interface ShopsLocationState {
  mensaje?: string;
}

export function ShopsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { usuarioLogueado, rolDe } = useUser();
  const userId = usuarioLogueado?.idUsuario ?? 0;
  const esAnfitrion = usuarioLogueado ? rolDe(userId) === 'anfitrion' : false;

  const estadoRuta = location.state as ShopsLocationState | null;
  const [tiendas, setTiendas] = useState<Tienda[]>([]);
  const [clases, setClases] = useState<Clase[]>([]);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [personajes, setPersonajes] = useState<Personaje[]>([]);
  const [objetos, setObjetos] = useState<ItemPublic[]>([]);
  const [objetosCargados, setObjetosCargados] = useState(false);
  const [seleccionada, setSeleccionada] = useState<Tienda | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(estadoRuta?.mensaje ?? null);

  // Filtros
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroPartida, setFiltroPartida] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('partida') || '';
    }
    return '';
  });

  const [tiendaAEliminar, setTiendaAEliminar] = useState<number | null>(null);
  const [errorAvisoModal, setErrorAvisoModal] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  function cargar() {
    setCargando(true);
    setError(null);
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    let activo = true;
    const cargarTiendas = async () => {
      try {
        const [tiendasObtenidas, clasesObtenidas] = await Promise.all([getShops(), getClasses()]);
        let partidasObtenidas: Partida[] = [];
        let personajesObtenidos: Personaje[] = [];
        try {
          partidasObtenidas = await api<Partida[]>('/partidas');
        } catch {
          partidasObtenidas = [];
        }
        try {
          personajesObtenidos = await api<Personaje[]>('/personajes');
        } catch {
          personajesObtenidos = [];
        }
        if (activo) {
          setTiendas(tiendasObtenidas);
          setClases(clasesObtenidas);
          setPartidas(partidasObtenidas);
          setPersonajes(personajesObtenidos);
        }
      } catch (err) {
        if (activo) setError(getErrorMessage(err));
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargarTiendas();
    return () => {
      activo = false;
    };
  }, [revision]);

  // Carga los objetos del catálogo bajo demanda al abrir una tienda.
  async function seleccionarTienda(tienda: Tienda): Promise<void> {
    setSeleccionada(tienda);
    if (!objetosCargados) {
      try {
        const items = await getItems();
        setObjetos(items);
        setObjetosCargados(true);
      } catch {
        setObjetos([]);
      }
    }
  }

  const misPersonajes = useMemo(() => {
    return personajes.filter((personaje) => personaje.idUsuarioJugador === userId);
  }, [personajes, userId]);

  const partidasDelUsuario = useMemo(() => {
    return partidas.filter((partida) => {
      const esHost = partida.idUsuarioAnfitrion === userId;
      const tienePj = misPersonajes.some((pj) => pj.idPartida === partida.idPartida);
      return esHost || tienePj;
    });
  }, [partidas, userId, misPersonajes]);

  async function handleEliminar(idTienda: number) {
    setError(null);
    setMensaje(null);
    try {
      await deleteShop(idTienda);
      setTiendas((prev) => prev.filter((tienda) => tienda.idTienda !== idTienda));
      if (seleccionada?.idTienda === idTienda) setSeleccionada(null);
      setMensaje('Tienda eliminada.');
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      setErrorAvisoModal(msg);
    }
  }

  const tiposTienda = [...new Set(tiendas.map((tienda) => tienda.claseTienda))]
    .filter(Boolean)
    .sort();

  const tiendasFiltradas = tiendas.filter((tienda) => {
    const coincideTexto =
      !busqueda.trim() ||
      tienda.nombre.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase()) ||
      tienda.claseTienda.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase());
    const coincideTipo = !filtroTipo || tienda.claseTienda === filtroTipo;
    const coincidePartida =
      !filtroPartida ||
      tienda.idPartida === undefined ||
      tienda.idPartida === null ||
      String(tienda.idPartida) === String(filtroPartida);

    return coincideTexto && coincideTipo && coincidePartida;
  });

  function nombreClase(idClaseVal: number | null | undefined): string {
    if (!idClaseVal) return '—';
    return (
      clases.find((clase) => clase.idClase === idClaseVal)?.nombreClase ?? `Clase #${idClaseVal}`
    );
  }

  function nombrePartida(idPartidaVal: number | null | undefined): string {
    if (!idPartidaVal) return 'Global / Sin asignar';
    return (
      partidas.find((partida) => partida.idPartida === idPartidaVal)?.nombre ??
      `Partida #${idPartidaVal}`
    );
  }

  const esAnfitrionDePartida = (idPartidaVal?: number | null) => {
    if (!esAnfitrion) return false;
    if (!idPartidaVal) return true;
    const partida = partidas.find((pt) => Number(pt.idPartida) === Number(idPartidaVal));
    return partida ? Number(partida.idUsuarioAnfitrion) === Number(userId) : true;
  };

  const objetosDeTienda = useMemo(() => {
    if (!seleccionada) return [];
    return objetos
      .filter((obj) => obj.idPersonaje === null && obj.idTienda === seleccionada.idTienda)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, undefined, { sensitivity: 'base' }));
  }, [seleccionada, objetos]);

  return (
    <section className="shops-page-s1">
      <header className="shops-page-s2">
        <div>
          <p className="shops-page-s3">Comercio del sistema</p>
          <h1 className="shops-page-s4">Tiendas</h1>
        </div>
        {esAnfitrion && (
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              navigate(filtroPartida ? `/stores/new?partida=${filtroPartida}` : '/stores/new')
            }
          >
            + Nueva Tienda
          </button>
        )}
      </header>

      {mensaje && !cargando && (
        <p role="status" className="shops-page-s5">
          {mensaje}
        </p>
      )}
      {error && (
        <div role="alert" className="shops-page-s6">
          <span>{error}</span>
          <button type="button" onClick={cargar} className="btn-secondary">
            Reintentar
          </button>
        </div>
      )}

      {/* Filtros */}
      <div className="tienda-filtros shops-page-s13">
        <label htmlFor="filtro-buscar-tienda" className="shops-page-s14">
          <span>Buscar:</span>
        </label>
        <input
          id="filtro-buscar-tienda"
          aria-label="Buscar por nombre o tipo"
          type="search"
          placeholder="Nombre o tipo"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="shops-page-s15"
        />
        <label htmlFor="filtro-tipo-tienda" className="shops-page-s14">
          <span>Tipo:</span>
        </label>
        <select
          id="filtro-tipo-tienda"
          aria-label="Filtrar por tipo"
          value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value)}
          className="shops-page-s16"
        >
          <option value="">Todos los tipos</option>
          {tiposTienda.map((tipo) => (
            <option key={tipo} value={tipo}>
              {tipo}
            </option>
          ))}
        </select>
        {partidas.length > 0 && (
          <>
            <label htmlFor="filtro-partida-tienda" className="shops-page-s14">
              <span>Partida:</span>
            </label>
            <select
              id="filtro-partida-tienda"
              aria-label="Filtrar por partida"
              value={filtroPartida}
              onChange={(e) => setFiltroPartida(e.target.value)}
              className="shops-page-s16"
            >
              <option value="">Todas las partidas</option>
              {(partidasDelUsuario.length > 0 ? partidasDelUsuario : partidas).map((partida) => (
                <option key={partida.idPartida} value={String(partida.idPartida)}>
                  {partida.nombre} (#{partida.idPartida})
                </option>
              ))}
            </select>
          </>
        )}
        {(busqueda || filtroTipo || filtroPartida) && (
          <button
            type="button"
            className="btn-secondary shops-page-s17"
            onClick={() => {
              setBusqueda('');
              setFiltroTipo('');
              setFiltroPartida('');
            }}
          >
            Quitar filtros
          </button>
        )}
      </div>

      {cargando && <Loading message="Cargando tiendas..." />}

      {!cargando && !error && tiendasFiltradas.length === 0 && (
        <p className="shops-page-s18">
          {busqueda || filtroTipo || filtroPartida
            ? 'No hay tiendas que coincidan con los filtros.'
            : 'No hay tiendas registradas en el sistema.'}
        </p>
      )}

      {/* Tabla de tiendas */}
      {!cargando && tiendasFiltradas.length > 0 && (
        <div className="tabla-scroll">
          <table className="app-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nombre</th>
                <th>Tipo</th>
                <th>Partida</th>
                <th>Clase vinculada</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {tiendasFiltradas.map((tienda) => (
                <tr
                  key={String(tienda.idTienda)}
                  className={`shops-page-row ${
                    seleccionada?.idTienda === tienda.idTienda ? 'shops-page-row--selected' : ''
                  }`}
                  onClick={() => void seleccionarTienda(tienda)}
                >
                  <td className="shops-page-s19">#{tienda.idTienda}</td>
                  <td className="shops-page-s20">{tienda.nombre}</td>
                  <td>
                    <span className="badge badge-info">{tienda.claseTienda}</span>
                  </td>
                  <td className="shops-page-s21">
                    {tienda.idPartida ? nombrePartida(tienda.idPartida) : 'Global'}
                  </td>
                  <td className="shops-page-s21">{nombreClase(tienda.idClase)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-secondary shops-page-s22"
                      onClick={(e) => {
                        e.stopPropagation();
                        void seleccionarTienda(tienda);
                      }}
                    >
                      Ver catálogo
                    </button>
                    {esAnfitrionDePartida(tienda.idPartida) && (
                      <>
                        <button
                          type="button"
                          className="btn-secondary shops-page-s22"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/stores/${tienda.idTienda}/edit`);
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTiendaAEliminar(tienda.idTienda);
                          }}
                        >
                          Eliminar
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Panel de detalle y Catálogo de objetos de la tienda */}
      {seleccionada && (
        <aside className="shops-page-s23">
          <div className="shops-page-s24">
            <h3 className="shops-page-s8">
              Tienda #{seleccionada.idTienda}: {seleccionada.nombre}
            </h3>
            <button
              type="button"
              className="btn-secondary shops-page-s25"
              onClick={() => setSeleccionada(null)}
            >
              <CloseIcon size={14} /> Cerrar
            </button>
          </div>
          <dl className="shops-page-s26">
            <div>
              <dt className="shops-page-s20">Tipo de tienda</dt>
              <dd className="shops-page-s27">{seleccionada.claseTienda}</dd>
            </div>
            <div>
              <dt className="shops-page-s20">Partida</dt>
              <dd className="shops-page-s27">{nombrePartida(seleccionada.idPartida)}</dd>
            </div>
            <div>
              <dt className="shops-page-s20">Clase vinculada</dt>
              <dd className="shops-page-s27">{nombreClase(seleccionada.idClase)}</dd>
            </div>
          </dl>

          <hr className="shops-page-s28" />

          <h4 className="shops-page-s29">Catálogo de Objetos ({objetosDeTienda.length})</h4>
          <p className="shops-page-s30">
            Venta según tipo de tienda ({seleccionada.claseTienda}). La compra de objetos es
            exclusiva de Catálogo &gt; Objetos.
          </p>

          {objetosDeTienda.length === 0 ? (
            <p className="shops-page-s31">Actualmente no hay objetos asociados a esta tienda.</p>
          ) : (
            <div className="shops-page-s32">
              {objetosDeTienda.map((obj) => (
                <div key={obj.idObjeto} className="shops-page-s33">
                  <div className="shops-page-s34">
                    <span className="shops-page-s35">{obj.tipoObjeto}</span>
                  </div>

                  <div className="shops-page-s36">
                    <strong className="shops-page-s37">{obj.nombre}</strong>
                    <span className="shops-page-s38">
                      <CoinIcon size={14} /> ${obj.valor}
                    </span>
                  </div>

                  {obj.descripcion && <p className="shops-page-s39">{obj.descripcion}</p>}

                  <div className="shops-page-s40">
                    <span>#{obj.idObjeto}</span>
                    <span>•</span>
                    <span>Nivel {obj.nivelObjeto}</span>
                    {obj.esUnico && (
                      <>
                        <span>•</span>
                        <span className="shops-page-s41">Único</span>
                        <span className="shops-page-s42">(Se puede vender)</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      )}

      <Modal
        isOpen={tiendaAEliminar !== null}
        title="Eliminar Tienda"
        message="¿Seguro que querés eliminar esta tienda? Si tiene objetos asociados, no se podrá eliminar."
        confirmText="Eliminar"
        onConfirm={() => {
          const idTienda = tiendaAEliminar;
          setTiendaAEliminar(null);
          if (idTienda !== null) void handleEliminar(idTienda);
        }}
        onCancel={() => setTiendaAEliminar(null)}
      />
      <NoticeModal mensaje={errorAvisoModal} onClose={() => setErrorAvisoModal(null)} />
    </section>
  );
}
