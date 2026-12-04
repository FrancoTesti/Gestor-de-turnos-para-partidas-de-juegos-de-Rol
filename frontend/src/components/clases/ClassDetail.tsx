import type { Clase, BaseDetailProps } from '../../interfaces';
import { ShieldIcon } from '../ui';
import './classes.css';
import './ClassDetail.inline.css';

export interface ClassDetailProps extends BaseDetailProps<Clase> {
  clase: Clase | null;
}

export function ClassDetail({ clase, onVolver, onCerrar, onEditar }: ClassDetailProps) {
  const cerrar = onVolver || onCerrar;

  if (!clase) {
    return (
      <div className="clase-detalle-card">
        <p>No se ha seleccionado ninguna clase.</p>
        {cerrar && (
          <button type="button" className="btn-secondary" onClick={cerrar}>
            Volver al listado
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="clase-detalle-card">
      <div className="entity-header">
        <h2>Detalle de Clase #{clase.idClase}</h2>
        {cerrar && (
          <button type="button" className="btn-secondary" onClick={cerrar}>
            ← Volver
          </button>
        )}
      </div>

      <div className="class-detail-s1">
        <h3 className="class-detail-s2">
          <ShieldIcon size={20} /> {clase.nombreClase}
        </h3>
        <p className="class-detail-s3">{clase.descripcionClase}</p>
      </div>

      {onEditar && (
        <div className="clase-acciones class-detail-s4">
          <button type="button" className="btn-primary" onClick={() => onEditar(clase)}>
            Editar esta Clase
          </button>
        </div>
      )}
    </div>
  );
}
