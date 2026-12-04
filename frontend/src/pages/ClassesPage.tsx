/**
 * ClassesPage — Módulo Alejandro Ciesco
 * Listado y detalle de Clases de Personaje (/classes).
 * El formulario de alta y edición vive en su propia ruta/componente (ClassFormPage).
 */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Clase } from '../interfaces';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import { enfocarAlMontar } from '../hooks/enfocarAlMontar';
import { ClassDetail } from '../components/clases/ClassDetail';
import { ClassList } from '../components/clases/ClassList';
import { deleteClass, getClasses } from '../services/class.service';
import './UsersPage.css';
import './ClassesPage.inline.css';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

interface ClassesLocationState {
  mensaje?: string;
}

export function ClassesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { usuarioLogueado, rolDe } = useUser();
  const { showToast } = useToast();
  const esAnfitrion = usuarioLogueado ? rolDe(usuarioLogueado.idUsuario) === 'anfitrion' : false;

  const estadoRuta = location.state as ClassesLocationState | null;
  const [clases, setClases] = useState<Clase[]>([]);
  const [seleccionada, setSeleccionada] = useState<Clase | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(estadoRuta?.mensaje ?? null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let activo = true;
    const cargarClases = async () => {
      try {
        const data = await getClasses();
        if (activo) {
          setClases(data);
        }
      } catch (err) {
        if (activo) setError(getErrorMessage(err));
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargarClases();
    return () => {
      activo = false;
    };
  }, [revision]);

  function reload() {
    setCargando(true);
    setError(null);
    setRevision((value) => value + 1);
  }

  async function handleDelete(idClase: number): Promise<void> {
    setError(null);
    setMensaje(null);
    try {
      await deleteClass(idClase);
      setClases((prev) => prev.filter((clase) => clase.idClase !== idClase));
      if (seleccionada?.idClase === idClase) setSeleccionada(null);
      setMensaje('Clase eliminada correctamente.');
      showToast('Clase eliminada correctamente', 'info');
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      showToast(msg, 'error');
    }
  }

  const clasesFiltradas = busqueda.trim()
    ? clases.filter(
        (clase) =>
          clase.nombreClase.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase()) ||
          clase.descripcionClase.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase()),
      )
    : clases;

  const claseSeleccionada =
    seleccionada && clasesFiltradas.some((clase) => clase.idClase === seleccionada.idClase)
      ? seleccionada
      : null;

  return (
    <section className="classes-page-s1">
      <header className="classes-page-s2">
        <div>
          <p className="classes-page-s3">Catálogo del sistema</p>
          <h1 className="classes-page-s4">Clases de Personaje</h1>
        </div>
        {esAnfitrion && (
          <button type="button" className="btn-primary" onClick={() => navigate('/classes/new')}>
            + Nueva Clase
          </button>
        )}
      </header>

      {mensaje && !cargando && (
        <p role="status" className="classes-page-s5">
          {mensaje}
        </p>
      )}
      {error && (
        <div role="alert" className="classes-page-s6">
          <span>{error}</span>
          <button type="button" onClick={reload} className="btn-secondary classes-page-s7">
            Reintentar
          </button>
        </div>
      )}

      <div className="classes-page-s10">
        <label htmlFor="buscarClase" className="classes-page-s11">
          <span>Buscar:</span>
          <input
            id="buscarClase"
            type="search"
            placeholder="Nombre o descripción"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            className="classes-page-s12"
          />
        </label>
        {busqueda && (
          <button type="button" className="btn-secondary" onClick={() => setBusqueda('')}>
            Quitar filtro
          </button>
        )}
      </div>

      {!cargando && !error && clasesFiltradas.length === 0 && (
        <p className="classes-page-s13">
          {busqueda
            ? 'No hay clases que coincidan con la búsqueda.'
            : 'No hay clases registradas en el sistema.'}
        </p>
      )}

      <ClassList
        clases={clasesFiltradas}
        claseSeleccionadaId={claseSeleccionada?.idClase}
        cargando={cargando}
        onSeleccionar={(clase) => setSeleccionada(clase)}
        onEditar={esAnfitrion ? (clase) => navigate(`/classes/${clase.idClase}/edit`) : undefined}
        onEliminar={esAnfitrion ? (id) => void handleDelete(id) : undefined}
      />

      {claseSeleccionada && (
        <div
          ref={enfocarAlMontar}
          tabIndex={-1}
          className="usuario-modal-overlay"
          onClick={() => setSeleccionada(null)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setSeleccionada(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="usuario-modal-content" onClick={(event) => event.stopPropagation()}>
            <ClassDetail
              clase={claseSeleccionada}
              onVolver={() => setSeleccionada(null)}
              onCerrar={() => setSeleccionada(null)}
              onEditar={
                esAnfitrion
                  ? (clase) => {
                      setSeleccionada(null);
                      navigate(`/classes/${clase.idClase}/edit`);
                    }
                  : undefined
              }
            />
            <button
              type="button"
              className="btn-secondary classes-page-s14"
              onClick={() => setSeleccionada(null)}
            >
              Cerrar detalle
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
