/**
 * ClasesPage — Módulo Alejandro Ciesco
 * Gestión completa de Clases de Personaje con CRUD integrado a la API real.
 *
 * Reglas de acceso:
 *  - Todos los usuarios logueados pueden ver las clases.
 *  - Solo anfitriones pueden crear, editar o eliminar.
 *
 * La eliminación falla si hay personajes o tiendas vinculadas (error 409 del
 * backend). El mensaje se muestra al usuario sin recargar la página.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useInRouterContext } from 'react-router-dom';
import type { Clase } from '../interfaces';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import ClassDetail from '../components/clases/ClassDetail';
import ClassForm from '../components/clases/ClassForm';
import ClassList from '../components/clases/ClassList';
import {
  updateClass,
  createClass,
  deleteClass,
  getClasses,
  type UpdateClassData,
  type CreateClassData,
} from '../services/class.service';
import './UsersPage.css';

type ViewMode = 'listado' | 'formulario';

function getErrorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Error inesperado';
}

import type { NavigateFunction } from 'react-router-dom';

export interface ClassesPageProps {
  modo?: 'nueva' | 'editar';
}

interface ClassesPageContentProps extends ClassesPageProps {
  navigate?: NavigateFunction;
  params?: { id?: string };
}

function ClassesPageWithNav(props: ClassesPageProps) {
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();
  return <ClassesPageContent {...props} navigate={navigate} params={params} />;
}

export function ClassesPage(props: ClassesPageProps) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <ClassesPageWithNav {...props} />;
  }
  return <ClassesPageContent {...props} />;
}

function ClassesPageContent({ modo, navigate, params }: ClassesPageContentProps) {
  const { usuarioLogueado, rolDe } = useUser();
  const esAnfitrion = usuarioLogueado ? rolDe(usuarioLogueado.idUsuario) === 'anfitrion' : false;

  const [clases, setClases] = useState<Clase[]>([]);
  const [seleccionada, setSeleccionada] = useState<Clase | null>(null);
  const [enEdicion, setEnEdicion] = useState<Clase | null>(null);
  const [vista, setVista] = useState<ViewMode>(modo ? 'formulario' : 'listado');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let activo = true;
    getClasses()
      .then((data) => {
        if (activo) {
          setClases(data);
        }
      })
      .catch((e) => {
        if (activo) setError(getErrorMessage(e));
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [revision]);

  // Si se ingresa por ruta /classes/new o /classes/:id/edit, ajustar vista y elemento en edición
  useEffect(() => {
    if (modo === 'nueva') {
      setVista('formulario');
      setEnEdicion(null);
    } else if (modo === 'editar' && params?.id && clases.length > 0) {
      const encontrada = clases.find((c) => c.idClase === Number(params.id));
      if (encontrada) {
        setEnEdicion(encontrada);
        setVista('formulario');
      }
    } else if (!modo) {
      setVista('listado');
      setEnEdicion(null);
    }
  }, [modo, params?.id, clases]);

  function reload() {
    setCargando(true);
    setError(null);
    setRevision((value) => value + 1);
  }

  const { showToast } = useToast();

  async function handleSave(data: CreateClassData | UpdateClassData): Promise<void> {
    setGuardando(true);
    setError(null);
    setMensaje(null);
    try {
      if (enEdicion) {
        const actualizada = await updateClass(enEdicion.idClase, data as UpdateClassData);
        setClases((prev) => prev.map((c) => (c.idClase === actualizada.idClase ? actualizada : c)));
        setSeleccionada(actualizada);
        setMensaje('Clase actualizada correctamente.');
        showToast('Clase actualizada correctamente', 'success');
      } else {
        const nueva = await createClass(data as CreateClassData);
        setClases((prev) => [...prev, nueva]);
        setSeleccionada(nueva);
        setMensaje('Clase creada correctamente.');
        showToast('Clase creada correctamente', 'success');
      }
      setVista('listado');
      setEnEdicion(null);
      if (navigate) {
        navigate('/classes');
      }
    } catch (e) {
      const msg = getErrorMessage(e);
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function handleDelete(idClase: number): Promise<void> {
    setError(null);
    setMensaje(null);
    try {
      await deleteClass(idClase);
      setClases((prev) => prev.filter((c) => c.idClase !== idClase));
      if (seleccionada?.idClase === idClase) setSeleccionada(null);
      setMensaje('Clase eliminada correctamente.');
      showToast('Clase eliminada correctamente', 'info');
    } catch (e) {
      const msg = getErrorMessage(e);
      setError(msg);
      showToast(msg, 'error');
    }
  }

  const clasesFiltradas = busqueda.trim()
    ? clases.filter((c) =>
        c.nombreClase.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase()) ||
        c.descripcionClase.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase()),
      )
    : clases;

  const claseSeleccionada = seleccionada && clasesFiltradas.some((c) => c.idClase === seleccionada.idClase) ? seleccionada : null;

  return (
    <section style={{ padding: '0.5rem 0' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <p style={{ fontSize: '0.8rem', color: 'var(--accent)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.05em', margin: 0 }}>
            Catálogo del sistema
          </p>
          <h1 style={{ margin: '0.25rem 0 0' }}>Clases de Personaje</h1>
        </div>
        {vista === 'listado' && esAnfitrion && (
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              if (navigate) {
                navigate('/classes/new');
              } else {
                setEnEdicion(null);
                setVista('formulario');
              }
            }}
          >
            + Nueva Clase
          </button>
        )}
      </header>

      {mensaje && (
        <p role="status" style={{ color: 'var(--success-text)', background: 'var(--success-bg)', border: '1px solid var(--success-border)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-sm)', marginBottom: '1rem', fontWeight: 500 }}>
          {mensaje}
        </p>
      )}
      {error && (
        <div role="alert" style={{ color: 'var(--error-text)', background: 'var(--error-bg)', border: '1px solid var(--error-border)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-sm)', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span>{error}</span>
          {vista === 'listado' && (
            <button type="button" onClick={reload} className="btn-secondary" style={{ marginLeft: '1rem' }}>
              Reintentar
            </button>
          )}
        </div>
      )}

      {vista === 'formulario' ? (
        <div style={{ maxWidth: '640px' }}>
          <ClassForm
            claseInicial={enEdicion}
            onGuardar={handleSave}
            onCancelar={() => {
              setEnEdicion(null);
              setVista('listado');
              if (navigate) {
                navigate('/classes');
              }
            }}
          />
          {guardando && <p role="status" style={{ marginTop: '0.75rem', color: 'var(--text-muted)' }}>Guardando…</p>}
        </div>
      ) : (
        <>
          <div style={{ marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="buscarClase" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span>Buscar:</span>
              <input
                id="buscarClase"
                type="search"
                placeholder="Nombre o descripción"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                style={{ padding: '0.55rem 0.85rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--bg-card-secondary)', color: 'var(--text-h)', width: '260px' }}
              />
            </label>
            {busqueda && (
              <button type="button" className="btn-secondary" onClick={() => setBusqueda('')}>
                Quitar filtro
              </button>
            )}
          </div>

          {!cargando && !error && clasesFiltradas.length === 0 && (
            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '1rem', background: 'var(--bg-card)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border)' }}>
              {busqueda ? 'No hay clases que coincidan con la búsqueda.' : 'No hay clases registradas en el sistema.'}
            </p>
          )}

          <ClassList
            clases={clasesFiltradas}
            claseSeleccionadaId={claseSeleccionada?.idClase}
            cargando={cargando}
            onSeleccionar={(c) => setSeleccionada(c)}
            onEditar={esAnfitrion ? (c) => {
              if (navigate) {
                navigate(`/classes/${c.idClase}/edit`);
              } else {
                setEnEdicion(c);
                setVista('formulario');
              }
            } : undefined}
            onEliminar={esAnfitrion ? (id) => void handleDelete(id) : undefined}
          />

          {claseSeleccionada && (
            <div
              className="usuario-modal-overlay"
              onClick={() => setSeleccionada(null)}
              role="dialog"
              aria-modal="true"
            >
              <div
                className="usuario-modal-content"
                onClick={(e) => e.stopPropagation()}
              >
                <ClassDetail
                  clase={claseSeleccionada}
                  onVolver={() => setSeleccionada(null)}
                  onCerrar={() => setSeleccionada(null)}
                  onEditar={esAnfitrion ? (c) => {
                    setSeleccionada(null);
                    if (navigate) {
                      navigate(`/classes/${c.idClase}/edit`);
                    } else {
                      setEnEdicion(c);
                      setVista('formulario');
                    }
                  } : undefined}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ marginTop: '1rem', width: '100%' }}
                  onClick={() => setSeleccionada(null)}
                >
                  Cerrar detalle
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export const ClasesPage = ClassesPage;
export default ClassesPage;

