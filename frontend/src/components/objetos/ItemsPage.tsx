import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Personaje, Tienda, Inventario } from '../../interfaces';
import { useUser } from '../../context/UserContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import {
  getItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  purchaseItem,
  type CreateItemData,
  type PurchaseItemData,
  type ItemPublic,
} from '../../services/item.service';
import { getCharacters } from '../../services/character.service';
import { getShops } from '../../services/shop.service';
import { PurchaseItemForm } from './PurchaseItemForm';
import { ItemDetail } from './ItemDetail';
import { ItemForm } from './ItemForm';
import { ItemList } from './ItemList';
import { Loading } from '../ui/Loading';
import { Modal } from '../ui/Modal';
import './items.css';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

export interface ItemsPageProps {
  /** Lo fija la ruta: sin modo = listado (/objects), 'nuevo' = /objects/new, 'editar' = /objects/:id/edit. */
  modo?: 'nuevo' | 'editar';
}

export function ItemsPage({ modo }: ItemsPageProps) {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const { usuarioLogueado, rolDe } = useUser();
  const userId = usuarioLogueado!.idUsuario;
  const host = rolDe(userId) === 'anfitrion';
  const [inventarios, setInventarios] = useState<Inventario[]>([]);
  const [sugerirPara, setSugerirPara] = useState('');
  const [objetos, setObjetos] = useState<ItemPublic[]>([]);
  const [tiendas, setTiendas] = useState<Tienda[]>([]);
  const [personajes, setPersonajes] = useState<Personaje[]>([]);
  const [seleccionado, setSeleccionado] = useState<ItemPublic | null>(null);
  const [aEliminar, setAEliminar] = useState<ItemPublic | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [nivel, setNivel] = useState('');
  const [valorMax, setValorMax] = useState('');
  const [cargando, setCargando] = useState(true);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [compraAbierta, setCompraAbierta] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([getItems(), getShops(), getCharacters(), api<Inventario[]>('/inventarios')])
      .then(([objetosObtenidos, tiendasObtenidas, personajesObtenidos, inventariosObtenidos]) => {
        if (!active) return;
        setObjetos(objetosObtenidos);
        setError(null);
        setTiendas(tiendasObtenidas);
        setPersonajes(personajesObtenidos.filter((p) => p.idUsuarioJugador === userId));
        setInventarios(inventariosObtenidos);
      })
      .catch((e) => {
        if (active) setError(getErrorMessage(e));
      })
      .finally(() => {
        if (active) setCargando(false);
      });
    return () => {
      active = false;
    };
  }, [userId, revision]);
  const cargarDatos = () => {
    setCargando(true);
    setError(null);
    setRevision((n) => n + 1);
  };

  // La vista y el objeto en edición se derivan de la ruta, no se guardan en estado.
  const enFormulario = modo !== undefined;
  const enEdicion =
    modo === 'editar' ? objetos.find((objeto) => objeto.idObjeto === Number(id)) : undefined;

  const tipos = useMemo(
    () => [...new Set(objetos.map((objeto) => objeto.tipoObjeto))].sort(),
    [objetos],
  );

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase();
    return objetos
      .filter((objeto) => {
        // Las instancias de objetos no únicos comprados pertenecen exclusivamente al inventario
        if (objeto.idPersonaje !== null && !objeto.esUnico) return false;

        const coincideTexto =
          !texto ||
          objeto.nombre.toLocaleLowerCase().includes(texto) ||
          objeto.descripcion.toLocaleLowerCase().includes(texto);
        const clase = personajes.find((p) => p.idPersonaje === Number(sugerirPara))?.idClase;
        const sugerido =
          !sugerirPara ||
          (objeto.idTienda !== null &&
            objeto.idPersonaje === null &&
            tiendas.some((t) => t.idTienda === objeto.idTienda && t.idClase === clase));
        const coincideTipo = !tipo || objeto.tipoObjeto === tipo;
        const coincideNivel = !nivel || objeto.nivelObjeto === Number(nivel);
        const coincideValor = !valorMax || objeto.valor <= Number(valorMax);
        return coincideTexto && coincideTipo && coincideNivel && coincideValor && sugerido;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, undefined, { sensitivity: 'base' }));
  }, [busqueda, objetos, tipo, nivel, valorMax, sugerirPara, personajes, tiendas]);

  async function handleSelect(objeto: ItemPublic): Promise<void> {
    setCompraAbierta(false);
    setCargandoDetalle(true);
    setErrorDetalle(null);
    try {
      setSeleccionado(await getItemById(objeto.idObjeto));
    } catch (e) {
      setSeleccionado(null);
      setErrorDetalle(getErrorMessage(e));
    } finally {
      setCargandoDetalle(false);
    }
  }

  const { showToast } = useToast();

  async function handleSave(datos: CreateItemData): Promise<void> {
    setError(null);
    setMensaje(null);
    try {
      if (enEdicion) {
        const actualizado = await updateItem(enEdicion.idObjeto, datos);
        setObjetos((actuales) =>
          actuales.map((objeto) =>
            objeto.idObjeto === actualizado.idObjeto ? actualizado : objeto,
          ),
        );
        setSeleccionado(actualizado);
        setMensaje('Objeto actualizado correctamente.');
        showToast('Objeto actualizado correctamente', 'success');
      } else {
        const creado = await createItem(datos);
        setObjetos((actuales) => [...actuales, creado]);
        setSeleccionado(creado);
        setMensaje('Objeto creado correctamente.');
        showToast('Objeto creado correctamente', 'success');
      }
      navigate('/objects');
    } catch (e) {
      const msg = getErrorMessage(e);
      setError(msg);
      showToast(msg, 'error');
    }
  }

  async function handleDelete(objeto: ItemPublic): Promise<void> {
    setError(null);
    setMensaje(null);
    try {
      await deleteItem(objeto.idObjeto);
      setObjetos((actuales) => actuales.filter((actual) => actual.idObjeto !== objeto.idObjeto));
      if (seleccionado?.idObjeto === objeto.idObjeto) setSeleccionado(null);
      setMensaje('Objeto eliminado correctamente.');
      showToast('Objeto eliminado correctamente', 'info');
    } catch (e) {
      const msg = getErrorMessage(e);
      setError(msg);
      showToast(msg, 'error');
    }
  }

  async function handlePurchase(data: PurchaseItemData): Promise<void> {
    if (host) {
      const msg = 'Los anfitriones no tienen permitido comprar objetos de la tienda.';
      setError(msg);
      showToast(msg, 'warning');
      return;
    }
    if (!seleccionado) return;
    setError(null);
    setMensaje(null);
    try {
      const resultado = await purchaseItem(seleccionado.idObjeto, data);
      if (seleccionado.esUnico) {
        setObjetos((actuales) =>
          actuales.map((objeto) =>
            objeto.idObjeto === resultado.objeto.idObjeto ? resultado.objeto : objeto,
          ),
        );
        setSeleccionado(resultado.objeto);
      }
      setPersonajes((actuales) =>
        actuales.map((personaje) =>
          personaje.idPersonaje === resultado.idPersonaje
            ? { ...personaje, dinero: resultado.dineroRestante }
            : personaje,
        ),
      );
      setCompraAbierta(false);
      setMensaje(`Compra realizada con éxito. Saldo restante: $${resultado.dineroRestante}.`);
      showToast(`Objeto comprado con éxito (${resultado.objeto.nombre})`, 'success');
    } catch (e) {
      const msg = getErrorMessage(e);
      setError(msg);
      showToast(msg, 'error');
    }
  }

  return (
    <section>
      <header className="seccion-header">
        <div>
          <p className="app-eyebrow">Inventario y tiendas</p>
          <h1>Administración de objetos</h1>
        </div>
        {!enFormulario && host && (
          <button className="btn-nuevo" type="button" onClick={() => navigate('/objects/new')}>
            Nuevo objeto
          </button>
        )}
      </header>

      {mensaje && (
        <p className="mensaje mensaje-exito" role="status">
          {mensaje}
        </p>
      )}
      {error && (
        <div className="mensaje mensaje-error" role="alert">
          <span>{error}</span>
          {!enFormulario && (
            <button type="button" onClick={() => void cargarDatos()}>
              Reintentar
            </button>
          )}
        </div>
      )}

      {modo === 'editar' && !enEdicion ? (
        // Entrada directa a /objects/:id/edit: se espera la carga antes de mostrar el formulario.
        cargando ? (
          <Loading message="Cargando objeto..." />
        ) : (
          <div>
            {!error && <p role="alert">No se encontró el objeto a editar.</p>}
            <button type="button" className="btn-secondary" onClick={() => navigate('/objects')}>
              Volver al listado
            </button>
          </div>
        )
      ) : enFormulario ? (
        <div className="panel-formulario">
          <ItemForm
            objeto={enEdicion}
            tiendas={tiendas}
            onGuardar={handleSave}
            onCancelar={() => navigate('/objects')}
          />
        </div>
      ) : (
        <>
          <div className="objeto-filtros" aria-label="Filtros de objetos">
            <label>
              Sugeridos por clase de mi personaje
              <select value={sugerirPara} onChange={(e) => setSugerirPara(e.target.value)}>
                <option value="">Todos los objetos</option>
                {personajes.map((p) => (
                  <option key={p.idPersonaje} value={p.idPersonaje}>
                    {p.nombreFicticio}
                  </option>
                ))}
              </select>
            </label>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o descripción"
            />
            <select
              aria-label="Filtrar por tipo de objeto"
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
            >
              <option value="">Todos los tipos</option>
              {tipos.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <div className="objeto-campos-numericos">
              <input
                type="number"
                min="1"
                value={nivel}
                onChange={(e) => setNivel(e.target.value)}
                placeholder="Nivel exacto"
                aria-label="Filtrar por nivel"
              />
              <input
                type="number"
                min="0"
                value={valorMax}
                onChange={(e) => setValorMax(e.target.value)}
                placeholder="Valor máx"
                aria-label="Filtrar por valor máximo"
              />
            </div>
          </div>
          <div className="objetos-layout">
            <ItemList
              objetos={filtrados}
              seleccionadoId={seleccionado?.idObjeto}
              cargando={cargando}
              onSeleccionar={(objeto) => void handleSelect(objeto)}
              onEditar={host ? (objeto) => navigate(`/objects/${objeto.idObjeto}/edit`) : undefined}
              onEliminar={host ? setAEliminar : undefined}
            />
            <aside className="panel-detalle panel-detalle-desktop">
              <ItemDetail
                objeto={seleccionado}
                cargando={cargandoDetalle}
                error={errorDetalle}
                nombreTienda={
                  tiendas.find((tienda) => tienda.idTienda === seleccionado?.idTienda)?.nombre
                }
                onComprar={
                  !host && seleccionado !== null && seleccionado.idTienda !== null
                    ? () => setCompraAbierta(true)
                    : undefined
                }
                deshabilitarCompra={host}
                motivoDeshabilitado="Los anfitriones no pueden comprar objetos de la tienda"
                onCerrar={
                  seleccionado
                    ? () => {
                        setSeleccionado(null);
                        setCompraAbierta(false);
                      }
                    : undefined
                }
              />
              {seleccionado && compraAbierta && (
                <PurchaseItemForm
                  objeto={seleccionado}
                  personajes={personajes}
                  inventarios={inventarios}
                  onComprar={handlePurchase}
                  onCancelar={() => setCompraAbierta(false)}
                />
              )}
            </aside>
          </div>

          {/* Modal Pop-up para mobile al cliquear cualquier objeto */}
          {seleccionado && (
            <div
              className="objeto-modal-mobile"
              role="dialog"
              aria-modal="true"
              onClick={() => {
                setSeleccionado(null);
                setCompraAbierta(false);
              }}
            >
              <div className="objeto-modal-mobile-content" onClick={(e) => e.stopPropagation()}>
                <ItemDetail
                  objeto={seleccionado}
                  cargando={cargandoDetalle}
                  error={errorDetalle}
                  nombreTienda={
                    tiendas.find((tienda) => tienda.idTienda === seleccionado?.idTienda)?.nombre
                  }
                  onComprar={
                    !host && seleccionado.idTienda !== null
                      ? () => setCompraAbierta(true)
                      : undefined
                  }
                  deshabilitarCompra={host}
                  motivoDeshabilitado="Los anfitriones no pueden comprar objetos de la tienda"
                  onCerrar={() => {
                    setSeleccionado(null);
                    setCompraAbierta(false);
                  }}
                />
                {compraAbierta && (
                  <PurchaseItemForm
                    objeto={seleccionado}
                    personajes={personajes}
                    inventarios={inventarios}
                    onComprar={async (d) => {
                      await handlePurchase(d);
                      setSeleccionado(null);
                    }}
                    onCancelar={() => setCompraAbierta(false)}
                  />
                )}
              </div>
            </div>
          )}
        </>
      )}

      <Modal
        isOpen={aEliminar !== null}
        title="Eliminar objeto"
        message={aEliminar ? `¿Seguro que querés eliminar "${aEliminar.nombre}"?` : undefined}
        confirmText="Eliminar"
        onConfirm={() => {
          const objeto = aEliminar;
          setAEliminar(null);
          if (objeto) void handleDelete(objeto);
        }}
        onCancel={() => setAEliminar(null)}
      />
    </section>
  );
}
