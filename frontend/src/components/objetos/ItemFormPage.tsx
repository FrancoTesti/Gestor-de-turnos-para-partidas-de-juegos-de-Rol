/**
 * ItemFormPage — Rutas /objects/new y /objects/:id/edit.
 * Encapsula únicamente el estado del formulario de objetos (sin filtros ni catálogo).
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Tienda } from '../../interfaces';
import { useToast } from '../../context/ToastContext';
import {
  createItem,
  getItemById,
  updateItem,
  type CreateItemData,
  type ItemPublic,
} from '../../services/item.service';
import { getShops } from '../../services/shop.service';
import { ItemForm } from './ItemForm';
import { Loading } from '../ui/Loading';
import './items.css';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

export function ItemFormPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const { showToast } = useToast();
  const esEdicion = Boolean(id);

  const [objeto, setObjeto] = useState<ItemPublic | undefined>(undefined);
  const [tiendas, setTiendas] = useState<Tienda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      setCargando(true);
      setError(null);
      try {
        const [tiendasObtenidas, objetoObtenido] = await Promise.all([
          getShops(),
          id ? getItemById(Number(id)) : Promise.resolve(undefined),
        ]);
        if (!activo) return;
        setTiendas(tiendasObtenidas);
        setObjeto(objetoObtenido);
      } catch (err) {
        if (activo) setError(getErrorMessage(err));
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargar();
    return () => {
      activo = false;
    };
  }, [id]);

  async function handleSave(datos: CreateItemData): Promise<void> {
    setError(null);
    try {
      if (objeto) {
        await updateItem(objeto.idObjeto, datos);
        showToast('Objeto actualizado correctamente', 'success');
        navigate('/objects', { state: { mensaje: 'Objeto actualizado correctamente.' } });
      } else {
        await createItem(datos);
        showToast('Objeto creado correctamente', 'success');
        navigate('/objects', { state: { mensaje: 'Objeto creado correctamente.' } });
      }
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
      </header>

      {error && (
        <div className="mensaje mensaje-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      {cargando ? (
        <Loading message={esEdicion ? 'Cargando objeto...' : 'Cargando tiendas...'} />
      ) : esEdicion && !objeto ? (
        <div>
          {!error && <p role="alert">No se encontró el objeto a editar.</p>}
          <button type="button" className="btn-secondary" onClick={() => navigate('/objects')}>
            Volver al listado
          </button>
        </div>
      ) : (
        <div className="panel-formulario">
          <ItemForm
            objeto={objeto}
            tiendas={tiendas}
            onGuardar={handleSave}
            onCancelar={() => navigate('/objects')}
          />
        </div>
      )}
    </section>
  );
}
