import { useCallback, useEffect } from 'react';
import { AlertTriangleIcon, CloseIcon } from './Icons';
import { classifyError } from './ErrorRenderer';
import './Modal.css';
import './NoticeModal.inline.css';

export interface NoticeModalProps {
  isOpen?: boolean;
  titulo?: string;
  mensaje?: string | null;
  onClose?: () => void;
  onCerrar?: () => void;
  tipo?: 'advertencia' | 'error' | 'info';
}

export function NoticeModal({
  isOpen,
  titulo,
  mensaje,
  onClose,
  onCerrar,
  tipo,
}: NoticeModalProps) {
  const cerrar = useCallback(() => {
    if (onClose) onClose();
    if (onCerrar) onCerrar();
  }, [onClose, onCerrar]);

  const estaAbierto = isOpen !== undefined ? isOpen && Boolean(mensaje) : Boolean(mensaje);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && estaAbierto) {
        cerrar();
      }
    }
    // Listener global necesario: Escape debe cerrar el modal aunque el foco esté fuera de él.
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [estaAbierto, cerrar]);

  if (!estaAbierto || !mensaje) return null;

  const clasificado = classifyError(mensaje);
  const tituloFinal =
    titulo ?? (clasificado.category === 'server' ? 'Aviso del Sistema' : clasificado.title);
  const tipoFinal =
    tipo ??
    (clasificado.alertType === 'error'
      ? 'error'
      : clasificado.alertType === 'info'
        ? 'info'
        : 'advertencia');

  return (
    <div
      className="modal-overlay notice-modal-s1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aviso-modal-titulo"
      onClick={cerrar}
    >
      <div className="modal-content notice-modal-s2" onClick={(e) => e.stopPropagation()}>
        <div className="notice-modal-s3">
          <button
            type="button"
            className="modal-close notice-modal-s4"
            onClick={cerrar}
            aria-label="Cerrar aviso"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="notice-modal-s5">
          <div className={`notice-modal-icon notice-modal-icon--${tipoFinal}`}>
            <AlertTriangleIcon size={26} />
          </div>
        </div>

        <h3 id="aviso-modal-titulo" className="notice-modal-s6">
          {tituloFinal}
        </h3>

        <p className="notice-modal-s7">{mensaje}</p>

        <button type="button" className="btn-primary notice-modal-s8" onClick={cerrar} autoFocus>
          Entendido
        </button>
      </div>
    </div>
  );
}
