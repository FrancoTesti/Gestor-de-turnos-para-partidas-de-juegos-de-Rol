/**
 * ClassFormPage — Rutas /classes/new y /classes/:id/edit.
 * Encapsula únicamente el estado del formulario (sin búsqueda ni listado).
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Clase } from '../interfaces';
import { useToast } from '../context/ToastContext';
import { ClassForm } from '../components/clases/ClassForm';
import { Loading } from '../components/ui/Loading';
import {
  createClass,
  getClassById,
  updateClass,
  type CreateClassData,
  type UpdateClassData,
} from '../services/class.service';
import './ClassesPage.inline.css';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export function ClassFormPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const { showToast } = useToast();
  const esEdicion = Boolean(id);

  const [claseInicial, setClaseInicial] = useState<Clase | null>(null);
  const [cargando, setCargando] = useState(esEdicion);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!id) return;

    let activo = true;
    const cargarClase = async () => {
      try {
        const clase = await getClassById(Number(id));
        if (activo) {
          setClaseInicial(clase);
          setError(null);
        }
      } catch (err) {
        if (activo) setError(getErrorMessage(err));
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargarClase();
    return () => {
      activo = false;
    };
  }, [id]);

  const claseActiva = esEdicion ? claseInicial : null;

  async function handleSave(data: CreateClassData | UpdateClassData): Promise<void> {
    setGuardando(true);
    setError(null);
    try {
      if (claseActiva) {
        await updateClass(claseActiva.idClase, data as UpdateClassData);
        showToast('Clase actualizada correctamente', 'success');
        navigate('/classes', { state: { mensaje: 'Clase actualizada correctamente.' } });
      } else {
        await createClass(data as CreateClassData);
        showToast('Clase creada correctamente', 'success');
        navigate('/classes', { state: { mensaje: 'Clase creada correctamente.' } });
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="classes-page-s1">
      <header className="classes-page-s2">
        <div>
          <p className="classes-page-s3">Catálogo del sistema</p>
          <h1 className="classes-page-s4">Clases de Personaje</h1>
        </div>
      </header>

      {error && (
        <div role="alert" className="classes-page-s6">
          <span>{error}</span>
        </div>
      )}

      {esEdicion && !claseActiva ? (
        cargando ? (
          <Loading message="Cargando clase..." />
        ) : (
          <div>
            {!error && <p role="alert">No se encontró la clase a editar.</p>}
            <button type="button" className="btn-secondary" onClick={() => navigate('/classes')}>
              Volver al listado
            </button>
          </div>
        )
      ) : (
        <div className="classes-page-s8">
          <ClassForm
            key={claseActiva?.idClase ?? 'nueva'}
            claseInicial={claseActiva}
            onGuardar={handleSave}
            onCancelar={() => navigate('/classes')}
          />
          {guardando && (
            <p role="status" className="classes-page-s9">
              Guardando…
            </p>
          )}
        </div>
      )}
    </section>
  );
}
