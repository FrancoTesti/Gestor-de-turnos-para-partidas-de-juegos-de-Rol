import { Link, useLocation } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import './NotFoundPage.inline.css';

export function NotFoundPage() {
  const { usuarioLogueado } = useUser();
  const { pathname } = useLocation();

  return (
    <div className="not-found-page-s1">
      <section className="not-found-page-s2">
        <h1 className="not-found-page-s3">Página no encontrada</h1>
        <p role="alert" className="not-found-page-s4">
          No existe ninguna sección en {pathname}.
        </p>
        <p className="not-found-page-s5">
          Revisá la dirección escrita o volvé a una sección disponible del gestor.
        </p>
        <div>
          {usuarioLogueado ? (
            <Link to="/dashboard" className="btn-primary not-found-page-action">
              Volver al dashboard
            </Link>
          ) : (
            <Link to="/login" className="btn-primary not-found-page-action">
              Ir al inicio de sesión
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
