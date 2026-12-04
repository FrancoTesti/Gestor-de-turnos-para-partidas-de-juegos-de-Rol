import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Personaje, Tienda, Inventario } from '../../interfaces';
import { useUser } from '../../context/UserContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import {
  getItems,
  getItemById,
  deleteItem,
  purchaseItem,
  type PurchaseItemData,
  type ItemPublic,
} from '../../services/item.service';
import { getCharacters } from '../../services/character.service';
import { getShops } from '../../services/shop.service';
import { PurchaseItemForm } from './PurchaseItemForm';
import { ItemDetail } from './ItemDetail';
import { ItemList } from './ItemList';
import { Modal } from '../ui/Modal';
import './items.css';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

interface ItemsLocationState {
  mensaje?: string;
}

export function ItemsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { usuarioLogueado, rolDe } = useUser();
  const { showToast } = useToast();
  const userId = usuarioLogueado!.idUsuario;
  const host = rolDe(userId) === 'anfitrion';

  const estadoRuta = location.state as ItemsLocationState | null;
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
  const [mensaje, setMensaje] = useState<string | null>(estadoRuta?.mensaje ?? null);
  const [compraAbierta, setCompraAbierta] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    const cargar = async () => {
      try {
        const [objetosObtenidos, tiendasObtenidas, personajesObtenidos] = await Promise.all([
          getItems(),
          getShops(),
          host ? Promise.resolve<Personaje[]>([]) : getCharacters(),
        ]);
        if (!active) return;
        setObjetos(objetosObtenidos);
        setError(null);
        setTiendas(tiendasObtenidas);
        setPersonajes(personajesObtenidos.filter((p) => p.idUsuarioJugador === userId));
      } catch (err) {
        if (active) setError(getErrorMessage(err));
      } finally {
        if (active) setCargando(false);
      }
    };
    void cargar();
    return () => {
      active = false;
    };
  }, [userId, host, revision]);

  const cargarDatos = () => {
    setCargando(true);
    setError(null);
    setRevision((n) => n + 1);
  };

  async function abrirCompra(): Promise<void> {
    setCompraAbierta(true);
    try {
      const inventariosObtenidos = await api<Inventario[]>('/inventarios');
      setInventarios(inventariosObtenidos);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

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
    } catch (err) {
      setSeleccionado(null);
      setErrorDetalle(getErrorMessage(err));
    } finally {
      setCargandoDetalle(false);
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
    } catch (err) {
      const msg = getErrorMessage(err);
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
    } catch (err) {
      const msg = getErrorMessage(err);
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
        {host && (
          <button className="btn-nuevo" type="button" onClick={() => navigate('/objects/new')}>
            Nuevo objeto
          </button>
        )}
      </header>

      {mensaje && !cargando && (
        <p className="mensaje mensaje-exito" role="status">
          {mensaje}
        </p>
      )}
      {error && (
        <div className="mensaje mensaje-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={cargarDatos}>
            Reintentar
          </button>
        </div>
      )}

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
                ? () => void abrirCompra()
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
                !host && seleccionado.idTienda !== null ? () => void abrirCompra() : undefined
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
                onComprar={async (datosCompra) => {
                  await handlePurchase(datosCompra);
                  setSeleccionado(null);
                }}
                onCancelar={() => setCompraAbierta(false)}
              />
            )}
          </div>
        </div>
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
