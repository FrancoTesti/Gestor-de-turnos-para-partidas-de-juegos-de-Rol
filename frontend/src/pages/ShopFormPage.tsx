/**
 * ShopFormPage — Rutas /stores/new y /stores/:id/edit.
 * Encapsula únicamente el estado del formulario de tiendas (sin filtros ni catálogo).
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import type { Clase, Partida, Tienda } from '../interfaces';
import { useUser } from '../context/UserContext';
import { api } from '../services/api';
import { Loading } from '../components/ui/Loading';
import { NoticeModal } from '../components/ui';
import { getClasses } from '../services/class.service';
import {
  createShop,
  getShopById,
  updateShop,
  type CreateShopData,
  type UpdateShopData,
} from '../services/shop.service';
import './ShopsPage.inline.css';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

const tiendaSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre de la tienda es obligatorio.'),
  claseTienda: z.string().min(1, 'El tipo de tienda es obligatorio.'),
});
type ErroresTienda = Partial<Record<keyof z.infer<typeof tiendaSchema>, string>>;

const TIPOS_TIENDA = [
  'General',
  'Armas',
  'Armaduras',
  'Magia',
  'Alquimia',
  'Pociones',
  'Reliquias',
  'Otro',
];

export function ShopFormPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const { usuarioLogueado } = useUser();
  const userId = usuarioLogueado?.idUsuario ?? 0;
  const esEdicion = Boolean(id);

  const [clases, setClases] = useState<Clase[]>([]);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [tiendaInicial, setTiendaInicial] = useState<Tienda | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [nombre, setNombre] = useState('');
  const [claseTienda, setClaseTienda] = useState('General');
  const [idClase, setIdClase] = useState<number | ''>('');
  const [idPartida, setIdPartida] = useState<number | ''>(() => {
    const param = searchParams.get('partida');
    return param ? Number(param) : '';
  });
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [erroresCampo, setErroresCampo] = useState<ErroresTienda>({});
  const [errorAvisoModal, setErrorAvisoModal] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      setCargando(true);
      setErrorCarga(null);
      try {
        const [clasesObtenidas, tiendaObtenida] = await Promise.all([
          getClasses(),
          id ? getShopById(Number(id)) : Promise.resolve(null),
        ]);
        let partidasObtenidas: Partida[] = [];
        try {
          partidasObtenidas = await api<Partida[]>('/partidas');
        } catch {
          partidasObtenidas = [];
        }
        if (!activo) return;
        setClases(clasesObtenidas);
        setPartidas(partidasObtenidas);
        if (tiendaObtenida) {
          setTiendaInicial(tiendaObtenida);
          setNombre(tiendaObtenida.nombre);
          setClaseTienda(tiendaObtenida.claseTienda);
          setIdClase(tiendaObtenida.idClase ?? '');
          setIdPartida(tiendaObtenida.idPartida ?? '');
        }
      } catch (err) {
        if (activo) setErrorCarga(getErrorMessage(err));
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargar();
    return () => {
      activo = false;
    };
  }, [id]);

  async function handleGuardar(event: React.FormEvent) {
    event.preventDefault();
    setErrorForm(null);
    setErroresCampo({});
    const validacion = tiendaSchema.safeParse({ nombre, claseTienda });
    if (!validacion.success) {
      const errs: ErroresTienda = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresTienda;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErroresCampo(errs);
      setErrorForm('Por favor, revisa los errores señalados en los campos.');
      return;
    }

    setGuardando(true);
    try {
      const data: CreateShopData | UpdateShopData = {
        nombre: validacion.data.nombre,
        claseTienda: validacion.data.claseTienda,
        idClase: idClase !== '' ? Number(idClase) : null,
        idPartida: idPartida !== '' ? Number(idPartida) : null,
      };

      if (tiendaInicial) {
        await updateShop(tiendaInicial.idTienda, data as UpdateShopData);
        navigate('/stores', { state: { mensaje: 'Tienda actualizada correctamente.' } });
      } else {
        await createShop(data as CreateShopData);
        navigate('/stores', { state: { mensaje: 'Tienda creada correctamente.' } });
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorForm(msg);
      setErrorAvisoModal(msg);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="shops-page-s1">
      <header className="shops-page-s2">
        <div>
          <p className="shops-page-s3">Comercio del sistema</p>
          <h1 className="shops-page-s4">Tiendas</h1>
        </div>
      </header>

      {errorCarga && (
        <div role="alert" className="shops-page-s6">
          <span>{errorCarga}</span>
        </div>
      )}

      {cargando ? (
        <Loading message={esEdicion ? 'Cargando tienda...' : 'Cargando formulario...'} />
      ) : esEdicion && !tiendaInicial ? (
        <div>
          {!errorCarga && <p role="alert">No se encontró la tienda a editar.</p>}
          <button type="button" className="btn-secondary" onClick={() => navigate('/stores')}>
            Volver al listado
          </button>
        </div>
      ) : (
        <div className="shops-page-s7">
          <h2 className="shops-page-s8">{esEdicion ? 'Editar Tienda' : 'Nueva Tienda'}</h2>
          {errorForm && (
            <p role="alert" className="shops-page-s9">
              {errorForm}
            </p>
          )}
          <form
            onSubmit={(event) => void handleGuardar(event)}
            noValidate
            className="shops-page-s10"
          >
            <label>
              Nombre de la tienda *
              <input
                type="text"
                required
                placeholder="Ej: Forja de Hierro Negro"
                value={nombre}
                onChange={(event) => {
                  setNombre(event.target.value);
                  setErroresCampo((prev) => ({ ...prev, nombre: undefined }));
                }}
                disabled={guardando}
                className="shops-page-s11"
              />
              {erroresCampo.nombre && <span className="campo-error">{erroresCampo.nombre}</span>}
            </label>
            <label>
              Tipo de tienda *
              <select
                required
                value={claseTienda}
                onChange={(event) => {
                  setClaseTienda(event.target.value);
                  setErroresCampo((prev) => ({ ...prev, claseTienda: undefined }));
                }}
                disabled={guardando}
                className="shops-page-s11"
              >
                {TIPOS_TIENDA.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {tipo}
                  </option>
                ))}
              </select>
              {erroresCampo.claseTienda && (
                <span className="campo-error">{erroresCampo.claseTienda}</span>
              )}
            </label>
            <label>
              Partida asignada (opcional)
              <select
                value={idPartida}
                onChange={(event) =>
                  setIdPartida(event.target.value ? Number(event.target.value) : '')
                }
                disabled={guardando}
                className="shops-page-s11"
              >
                <option value="">Sin partida específica</option>
                {partidas
                  .filter((partida) => Number(partida.idUsuarioAnfitrion) === Number(userId))
                  .map((partida) => (
                    <option key={partida.idPartida} value={partida.idPartida}>
                      {partida.nombre} (#{partida.idPartida})
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Clase vinculada (opcional — restringe qué objetos se sugieren)
              <select
                value={idClase}
                onChange={(event) =>
                  setIdClase(event.target.value ? Number(event.target.value) : '')
                }
                disabled={guardando}
                className="shops-page-s11"
              >
                <option value="">Sin restricción de clase</option>
                {clases.map((clase) => (
                  <option key={String(clase.idClase)} value={clase.idClase}>
                    {clase.nombreClase}
                  </option>
                ))}
              </select>
            </label>
            <div className="shops-page-s12">
              <button type="submit" className="btn-primary" disabled={guardando}>
                {guardando ? 'Guardando…' : esEdicion ? 'Actualizar' : 'Crear Tienda'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={guardando}
                onClick={() => navigate('/stores')}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      <NoticeModal mensaje={errorAvisoModal} onClose={() => setErrorAvisoModal(null)} />
    </section>
  );
}
