import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import type { Clase } from '../../interfaces';
import type { CreateClassData } from '../../services/class.service';
import './classes.css';

const claseSchema = z.object({
  nombreClase: z
    .string()
    .trim()
    .min(1, 'El nombre de la clase es obligatorio.')
    .max(50, 'El nombre no puede superar los 50 caracteres.'),
  descripcionClase: z
    .string()
    .trim()
    .min(1, 'La descripción de la clase es obligatoria.')
    .max(500, 'La descripción no puede superar los 500 caracteres.'),
});

export interface ClassFormProps {
  claseInicial?: Clase | null;
  onGuardar: (data: CreateClassData) => Promise<void>;
  onCancelar: () => void;
}
export type ClaseFormularioProps = ClassFormProps;

export default function ClassForm({
  claseInicial,
  onGuardar,
  onCancelar,
}: ClassFormProps) {
  const [nombreClase, setNombreClase] = useState(claseInicial?.nombreClase ?? '');
  const [descripcionClase, setDescripcionClase] = useState(claseInicial?.descripcionClase ?? '');
  const [fieldErrors, setFieldErrors] = useState<{ nombreClase?: string; descripcionClase?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const esEdicion = Boolean(claseInicial);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const validacion = claseSchema.safeParse({ nombreClase, descripcionClase });
    if (!validacion.success) {
      const errs: { nombreClase?: string; descripcionClase?: string } = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as 'nombreClase' | 'descripcionClase';
        if (campo && !errs[campo]) {
          errs[campo] = issue.message;
        }
      }
      setFieldErrors(errs);
      setError('Por favor, revisa los errores señalados en los campos.');
      return;
    }

    try {
      setGuardando(true);
      await onGuardar({
        nombreClase: validacion.data.nombreClase,
        descripcionClase: validacion.data.descripcionClase,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la clase.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="clase-form">
      <h3>{esEdicion ? 'Editar Clase de Personaje' : 'Crear Nueva Clase de Personaje'}</h3>

      {error && <div className="mensaje-error">{error}</div>}

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label htmlFor="nombreClase">Nombre de la Clase *</label>
          <input
            id="nombreClase"
            type="text"
            placeholder="Ej: Guerrero, Mago, Pícaro..."
            value={nombreClase}
            onChange={(e) => {
              setNombreClase(e.target.value);
              setFieldErrors((prev) => ({ ...prev, nombreClase: undefined }));
            }}
            disabled={guardando}
          />
          {fieldErrors.nombreClase && <span className="campo-error">{fieldErrors.nombreClase}</span>}
        </div>

        <div className="form-group">
          <label htmlFor="descripcionClase">Descripción de la Clase *</label>
          <textarea
            id="descripcionClase"
            rows={4}
            placeholder="Describe las habilidades, fortalezas y estilo de juego de esta clase..."
            value={descripcionClase}
            onChange={(e) => {
              setDescripcionClase(e.target.value);
              setFieldErrors((prev) => ({ ...prev, descripcionClase: undefined }));
            }}
            disabled={guardando}
          />
          {fieldErrors.descripcionClase && <span className="campo-error">{fieldErrors.descripcionClase}</span>}
        </div>

        <div className="clase-acciones">
          <button type="submit" className="btn-primary" disabled={guardando}>
            {guardando ? 'Guardando...' : esEdicion ? 'Actualizar Clase' : 'Crear Clase'}
          </button>
          <button type="button" className="btn-secondary" onClick={onCancelar} disabled={guardando}>
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}

export const ClaseFormulario = ClassForm;
