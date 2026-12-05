import { useEffect, useState, useMemo, useCallback, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import { Loading } from '../components/ui/Loading';
import {
  Modal,
  NoticeModal,
  TrendingUpIcon,
  CoinIcon,
  ShieldIcon,
  CloseIcon,
  SwordsIcon,
  PackageIcon,
} from '../components/ui';
import { enfocarAlMontar } from '../hooks/enfocarAlMontar';
import './ModulePage.css';
import './UsersPage.css';
import './ModulePage.inline.css';

type Row = Record<string, unknown>;
type Resource = 'partidas' | 'inventarios';
type Field = {
  key: string;
  label: string;
  type?: 'number' | 'boolean' | 'password';
  ref?: string;
  optional?: boolean;
  initial?: string | number | boolean;
  min?: number;
  max?: number;
  createOnly?: boolean;
};
type Config = { title: string; keys: string[]; fields: Field[] };
const field = (key: string, label: string, options: Omit<Field, 'key' | 'label'> = {}): Field => ({
  key,
  label,
  ...options,
});
const configs: Record<Resource, Config> = {
  partidas: {
    title: 'Partidas',
    keys: ['idPartida'],
    fields: [
      field('nombre', 'Nombre'),
      field('estado', 'Estado', { initial: 'activa' }),
      field('limiteJugadores', 'Límite de jugadores', { type: 'number', min: 1, initial: 4 }),
      field('esPrivada', 'Privada', { type: 'boolean', initial: false }),
      field('contrasena', 'Contraseña (vacía: conservar al editar)', {
        type: 'password',
        optional: true,
      }),
    ],
  },
  inventarios: {
    title: 'Inventarios',
    keys: ['idPersonaje', 'numInventario'],
    fields: [
      field('idPersonaje', 'Personaje', { ref: 'personajes', createOnly: true }),
      field('numInventario', 'Número de inventario', { type: 'number', min: 1, createOnly: true }),
      field('cantidadEspacio', 'Capacidad', { type: 'number', min: 1, max: 1000, initial: 10 }),
    ],
  },
};
const idKeys: Record<string, string> = {
  clases: 'idClase',
  partidas: 'idPartida',
  personajes: 'idPersonaje',
  tiendas: 'idTienda',
};
const label = (r: Row) => String(r.nombre ?? r.nombreClase ?? r.nombreFicticio ?? r.nickname ?? '');

// Precio de reventa aleatorio entre 70% y 80% del valor (reglas de cátedra: 70%-100%).
// Vive fuera de los componentes: solo se llama desde un evento, nunca durante el render.
function generarPrecioReventa(valorBase: number): number {
  const factor = 0.7 + Math.random() * 0.1;
  const minVenta = Math.ceil(valorBase * 0.7);
  const maxVenta = Math.floor(valorBase * 1.0);
  return Math.max(minVenta, Math.min(maxVenta, Math.round(valorBase * factor)));
}

type Alineacion = 'left' | 'center' | 'right' | undefined;

const alignClass = (alineacion: Alineacion) =>
  alineacion === 'left'
    ? 'module-page-align-left'
    : alineacion === 'center'
      ? 'module-page-align-center'
      : alineacion === 'right'
        ? 'module-page-align-right'
        : undefined;

export function ModulePage({ resource }: { resource: Resource }) {
  const accionesAlign: Alineacion =
    resource === 'inventarios' ? 'right' : resource === 'partidas' ? 'center' : undefined;
  const config = configs[resource];
  const { usuarioLogueado, rolDe } = useUser();
  const userId = usuarioLogueado!.idUsuario;
  const host = rolDe(userId) === 'anfitrion';
  const [rows, setRows] = useState<Row[]>([]);
  const [refs, setRefs] = useState<Record<string, Row[]>>({});
  const [selected, setSelected] = useState<Row | null>(null);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Row>({});
  const [error, setError] = useState('');
  const [errorAvisoModal, setErrorAvisoModal] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('personaje') || params.get('search') || '';
    }
    return '';
  });

  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('personaje') || params.get('search');
        if (q !== null) {
          setSearch(q);
        }
      }
    };
    syncFromUrl();
    // Listener global necesario: popstate (atrás/adelante del navegador) solo se emite en window.
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [resource]);

  const [aEliminar, setAEliminar] = useState<Row | null>(null);
  const [activeOnly, setActiveOnly] = useState(false);
  const [sortField, setSortField] = useState<string>('idPartida');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [soloMisPartidas, setSoloMisPartidas] = useState(false);
  const [revision, setRevision] = useState(0);

  const estaInscripto = useCallback(
    (r: Row) => {
      const idPartida = Number(r.idPartida);
      const tienePersonaje = (refs.personajes ?? []).some(
        (p) => Number(p.idPartida) === idPartida && Number(p.idUsuarioJugador) === userId,
      );
      const esHost = Number(r.idUsuarioAnfitrion) === userId;
      return Boolean(tienePersonaje || esHost);
    },
    [refs.personajes, userId],
  );

  const url = (r: Row) => `/${resource}/${config.keys.map((k) => r[k]).join('/')}`;
  useEffect(() => {
    let active = true;
    const cargarModulo = async () => {
      try {
        const [list, classes, games, characters, stores] = await Promise.all([
          api<Row[]>(`/${resource}`),
          ...['clases', 'partidas', 'personajes', 'tiendas'].map((recurso) =>
            api<Row[]>(`/${recurso}`),
          ),
        ]);
        if (active) {
          setRows(list);
          setRefs({ clases: classes, partidas: games, personajes: characters, tiendas: stores });
        }
      } catch (err) {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Error al cargar datos';
          setError(msg);
          setErrorAvisoModal(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void cargarModulo();
    return () => {
      active = false;
    };
  }, [resource, revision]);
  const allowed = (r?: Row) => {
    if (resource === 'inventarios') return true;
    return host && (!r || Number(r.idUsuarioAnfitrion) === Number(userId));
  };
  const startEdit = (r?: Row) => {
    setSelected(r ?? null);
    setValues(
      Object.fromEntries(
        config.fields.map((f) => [
          f.key,
          r?.[f.key] ?? f.initial ?? (f.type === 'boolean' ? false : ''),
        ]),
      ),
    );
    setEditing(true);
    setError('');
  };
  const { showToast } = useToast();
  const perform = async (work: () => Promise<unknown>, successMsg?: string) => {
    setBusy(true);
    setError('');
    try {
      await work();
      setEditing(false);
      if (resource === 'inventarios' && selected) {
        try {
          const updated = await api<Row>(url(selected));
          setSelected(updated);
        } catch {
          setSelected(null);
        }
      } else {
        setSelected(null);
      }
      setRevision((n) => n + 1);
      if (successMsg) {
        showToast(successMsg, 'success');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'No se pudo completar la operación';
      setError(msg);
      setErrorAvisoModal(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const isEdit = Boolean(selected);
    const msg =
      resource === 'partidas'
        ? isEdit
          ? 'Partida actualizada correctamente'
          : 'Partida creada correctamente'
        : isEdit
          ? 'Inventario actualizado correctamente'
          : 'Inventario creado correctamente';
    return perform(async () => {
      const data: Row = {};
      for (const f of config.fields) {
        if (selected && f.createOnly) continue;
        const value = values[f.key];
        if (f.optional && (value === '' || value === undefined)) {
          if (f.ref) data[f.key] = null;
          continue;
        }
        data[f.key] = f.type === 'number' || f.ref ? Number(value) : value;
      }
      if (resource === 'partidas' && !selected) data.idUsuarioAnfitrion = userId;
      if (resource === 'partidas' && !data.esPrivada) delete data.contrasena;
      await api(selected ? url(selected) : `/${resource}`, selected ? 'PUT' : 'POST', data);
    }, msg);
  };
  const detail = async (r: Row) => {
    setError('');
    try {
      setSelected(await api<Row>(url(r)));
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      setErrorAvisoModal(msg);
    }
  };
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    let res = rows.filter((r) => {
      let matchesSearch = true;
      if (term) {
        if (resource === 'partidas') {
          const cleanIdTerm = term.replace(/^(#|id\s*|partida\s*)/i, '').trim();
          if (/^\d+$/.test(cleanIdTerm)) {
            matchesSearch =
              String(r.idPartida) === cleanIdTerm || String(r.idPartida).startsWith(cleanIdTerm);
          } else {
            const nombre = String(r.nombre ?? '').toLowerCase();
            const anfitrion = String(r.nicknameAnfitrion ?? '').toLowerCase();
            matchesSearch =
              nombre.includes(term) ||
              anfitrion.includes(term) ||
              String(r.idPartida).includes(term);
          }
        } else {
          const cleanIdTerm = term.replace(/^#/, '').trim();
          const p = refs.personajes?.find((x) => x.idPersonaje === r.idPersonaje);
          const pName = p ? label(p).toLowerCase() : '';
          const matchesId =
            String(r.idPersonaje) === cleanIdTerm || String(r.idPersonaje).includes(cleanIdTerm);
          const matchesName = pName.includes(term);
          const matchesOther = Object.values(r).some(
            (v) => v !== null && v !== undefined && String(v).toLocaleLowerCase().includes(term),
          );
          matchesSearch = matchesId || matchesName || matchesOther;
        }
      }
      const matchesActive = !activeOnly || r.estado === 'activa';
      const matchesMisPartidas = !soloMisPartidas || resource !== 'partidas' || estaInscripto(r);
      return matchesSearch && matchesActive && matchesMisPartidas;
    });

    if (resource === 'partidas' && sortField === 'inscripto') {
      res = [...res].sort((a, b) => {
        const valA = estaInscripto(a) ? 1 : 0;
        const valB = estaInscripto(b) ? 1 : 0;
        return sortDir === 'asc' ? valB - valA : valA - valB;
      });
    } else if (resource === 'partidas' && sortField) {
      res = [...res].sort((a, b) => {
        let valA = a[sortField];
        let valB = b[sortField];
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortDir === 'asc' ? valA - valB : valB - valA;
        }
        valA = String(valA ?? '').toLowerCase();
        valB = String(valB ?? '').toLowerCase();
        if (valA === valB) return 0;
        const comp = valA > valB ? 1 : -1;
        return sortDir === 'asc' ? comp : -comp;
      });
    }

    return res;
  }, [
    rows,
    refs.personajes,
    search,
    activeOnly,
    soloMisPartidas,
    resource,
    sortField,
    sortDir,
    estaInscripto,
  ]);
  const columns =
    resource === 'inventarios'
      ? ['idPersonaje', 'personajeNombre', 'numInventario', 'cantidadEspacio']
      : [
          ...new Set([
            ...config.keys,
            ...config.fields.filter((f) => f.type !== 'password').map((f) => f.key),
            'nicknameAnfitrion',
          ]),
        ];
  const columnLabel = (key: string): string => {
    if (key === 'nicknameAnfitrion') return 'Nickname Anfitrión';
    if (key === 'idPartida') return 'Id de Partida';
    if (key === 'idPersonaje') return 'Id Personaje';
    if (key === 'personajeNombre') return 'Personaje';
    if (key === 'numInventario') return 'Núm. Inventario';
    return config.fields.find((f) => f.key === key)?.label ?? key;
  };
  const display = (r: Row, key: string) => {
    if (resource === 'inventarios') {
      if (key === 'idPersonaje') return `#${r.idPersonaje}`;
      if (key === 'personajeNombre') {
        const pj = refs.personajes?.find((x) => x.idPersonaje === r.idPersonaje);
        return pj ? label(pj) : '—';
      }
    }
    const f = config.fields.find((f) => f.key === key);
    const referenced = f?.ref && refs[f.ref]?.find((x) => x[idKeys[f.ref!]] === r[key]);
    if (referenced) return `${r[key]} — ${label(referenced)}`;
    if (key === 'estado') {
      const val = String(r[key] ?? '').toLowerCase();
      if (val === 'activa') return 'Activa';
      if (val === 'finalizada') return 'Finalizada';
      return val ? val.charAt(0).toUpperCase() + val.slice(1) : '—';
    }
    return typeof r[key] === 'boolean' ? (r[key] ? 'Sí' : 'No') : String(r[key] ?? '—');
  };
  return (
    <section className="module-page">
      <h1>{config.title}</h1>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <Loading message={`Cargando ${config.title.toLowerCase()}...`} />
      ) : (
        <>
          <button
            className="btn-secondary"
            disabled={busy}
            onClick={() => {
              setError('');
              setLoading(true);
              setRevision((n) => n + 1);
            }}
          >
            Actualizar listado
          </button>
          {!editing && allowed() && (
            <button className="btn-primary" onClick={() => startEdit()}>
              Crear
            </button>
          )}
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <h2>
                {selected ? 'Editar' : 'Crear'} {config.title.toLowerCase()}
              </h2>
              {config.fields
                .filter((f) => !selected || !f.createOnly)
                .map((f) => (
                  <label key={f.key}>
                    {f.label}
                    {f.ref ? (
                      <select
                        required={!f.optional}
                        value={String(values[f.key] ?? '')}
                        onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                      >
                        <option value="">Seleccionar</option>
                        {(refs[f.ref] ?? [])
                          .filter((r) => f.ref !== 'personajes' || r.idUsuarioJugador === userId)
                          .filter((r) => f.ref !== 'partidas' || r.idUsuarioAnfitrion === userId)
                          .map((r) => (
                            <option
                              key={String(r[idKeys[f.ref!]])}
                              value={String(r[idKeys[f.ref!]])}
                            >
                              {label(r)} (#{String(r[idKeys[f.ref!]])})
                            </option>
                          ))}
                      </select>
                    ) : f.key === 'estado' ? (
                      <select
                        value={String(values.estado)}
                        onChange={(e) => setValues({ ...values, estado: e.target.value })}
                      >
                        <option value="activa">Activa</option>
                        <option value="finalizada">Finalizada</option>
                      </select>
                    ) : (
                      <input
                        type={f.type === 'boolean' ? 'checkbox' : (f.type ?? 'text')}
                        required={!f.optional && f.type !== 'boolean'}
                        min={f.min}
                        max={f.max ?? (f.type === 'number' ? 2147483647 : undefined)}
                        step={f.type === 'number' ? 1 : undefined}
                        maxLength={f.type === 'password' ? 100 : undefined}
                        checked={f.type === 'boolean' ? Boolean(values[f.key]) : undefined}
                        value={f.type === 'boolean' ? undefined : String(values[f.key] ?? '')}
                        onChange={(e) =>
                          setValues({
                            ...values,
                            [f.key]: f.type === 'boolean' ? e.target.checked : e.target.value,
                          })
                        }
                      />
                    )}
                  </label>
                ))}
              <button className="btn-primary" disabled={busy} type="submit">
                Guardar
              </button>
              <button
                className="btn-secondary"
                type="button"
                disabled={busy}
                onClick={() => setEditing(false)}
              >
                Cancelar
              </button>
            </form>
          ) : (
            <>
              <div className="module-page-s1">
                <label htmlFor="modulo-buscar" className="module-page-s2">
                  {resource === 'partidas' ? 'Buscar por Id de Partida:' : 'Buscar:'}
                  <input
                    id="modulo-buscar"
                    value={search}
                    placeholder={
                      resource === 'partidas'
                        ? 'Buscar por Id de Partida'
                        : 'Filtrar por cualquier campo...'
                    }
                    onChange={(e) => setSearch(e.target.value)}
                    className="module-page-s3"
                  />
                </label>
                {resource === 'partidas' && (
                  <>
                    <label className="module-page-s4">
                      Ordenar por:
                      <select
                        value={sortField}
                        onChange={(e) => setSortField(e.target.value)}
                        className="module-page-s5"
                      >
                        <option value="idPartida">Id de Partida</option>
                        <option value="inscripto">Partidas en las que estoy inscripto</option>
                        <option value="nombre">Nombre</option>
                        <option value="limiteJugadores">Límite de Jugadores</option>
                        <option value="estado">Estado</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className="btn-secondary module-page-s6"
                      onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                      title="Alternar dirección de orden"
                    >
                      <span className="module-page-s7">
                        <TrendingUpIcon
                          size={14}
                          className={sortDir === 'desc' ? 'icon--flip-vertical' : undefined}
                        />
                        {sortDir === 'asc' ? 'Asc' : 'Desc'}
                      </span>
                    </button>
                    <div className="module-page-s8">
                      <button
                        type="button"
                        className={`${!soloMisPartidas ? 'btn-primary' : 'btn-secondary'} module-page-s6`}
                        onClick={() => setSoloMisPartidas(false)}
                      >
                        Ver todas las partidas
                      </button>
                      <button
                        type="button"
                        className={`${
                          soloMisPartidas ? 'btn-primary' : 'btn-secondary module-page-filter-off'
                        } module-page-s6`}
                        onClick={() => setSoloMisPartidas(true)}
                      >
                        Mis partidas (inscripto/dirigiendo)
                      </button>
                    </div>
                    <label className="module-page-s9">
                      <input
                        type="checkbox"
                        checked={activeOnly}
                        onChange={(e) => setActiveOnly(e.target.checked)}
                      />
                      Solo partidas activas
                    </label>
                  </>
                )}
                {(search || activeOnly || soloMisPartidas) && (
                  <button
                    type="button"
                    className="btn-secondary module-page-s10"
                    onClick={() => {
                      setSearch('');
                      setActiveOnly(false);
                      setSoloMisPartidas(false);
                    }}
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
              <div className="module-table">
                <table>
                  <thead>
                    <tr>
                      {columns.map((k, idx) => {
                        let thAlign: 'left' | 'center' | 'right' | undefined = undefined;
                        if (resource === 'inventarios') {
                          thAlign = idx === 0 ? 'left' : 'center';
                        } else if (resource === 'partidas') {
                          thAlign = 'center';
                        }
                        return (
                          <th key={k} className={alignClass(thAlign)}>
                            {columnLabel(k)}
                          </th>
                        );
                      })}
                      <th className={alignClass(accionesAlign)}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={url(r)}>
                        {columns.map((k, idx) => {
                          const val = display(r, k);
                          let align: 'left' | 'center' | 'right' | undefined = undefined;
                          if (resource === 'inventarios') {
                            align = idx === 0 ? 'left' : 'center';
                          } else if (resource === 'partidas') {
                            align = 'center';
                          }

                          let cellContent: ReactNode = val;
                          if (resource === 'inventarios' && k === 'personajeNombre') {
                            cellContent = <strong className="module-page-s11">{val}</strong>;
                          } else if (resource === 'partidas' && k === 'nombre') {
                            cellContent = <strong className="module-page-s11">{val}</strong>;
                          } else if (resource === 'partidas' && k === 'estado') {
                            const valLower = String(val).toLowerCase();
                            const esActiva =
                              valLower.includes('activa') || valLower.includes('activo');
                            const esFinalizada =
                              valLower.includes('finalizada') || valLower.includes('finalizado');
                            const claseEstado = esActiva
                              ? 'module-page-estado--activa'
                              : esFinalizada
                                ? 'module-page-estado--finalizada'
                                : '';
                            cellContent = (
                              <strong className={`module-page-estado ${claseEstado}`}>{val}</strong>
                            );
                          }

                          return (
                            <td
                              key={k}
                              title={val.length > 25 ? val : undefined}
                              className={alignClass(align)}
                            >
                              <div
                                className={`table-cell-content truncate module-page-cell-content ${alignClass(align)}`}
                              >
                                {cellContent}
                              </div>
                            </td>
                          );
                        })}
                        <td className={alignClass(accionesAlign)}>
                          <div
                            className={
                              accionesAlign
                                ? `module-page-actions module-page-actions--${accionesAlign}`
                                : undefined
                            }
                          >
                            <button
                              className={`btn-secondary module-page-s6 ${accionesAlign ? '' : 'module-page-btn-spaced'}`}
                              onClick={() => void detail(r)}
                              aria-label={`Ver detalle de ${label(r) || 'registro'}`}
                            >
                              Ver detalle
                            </button>
                            {allowed(r) && (
                              <>
                                <button
                                  className={`btn-primary module-page-s6 ${accionesAlign ? '' : 'module-page-btn-spaced'}`}
                                  onClick={() => startEdit(r)}
                                  aria-label={`Editar ${label(r) || 'registro'}`}
                                >
                                  Editar
                                </button>
                                <button
                                  className="btn-danger module-page-s6"
                                  disabled={busy}
                                  onClick={() => setAEliminar(r)}
                                  aria-label={`Eliminar ${label(r) || 'registro'}`}
                                >
                                  Eliminar
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!loading && !filtered.length && <p>No hay registros para mostrar.</p>}
              {selected && resource === 'partidas' && (
                <div
                  className="usuario-modal-overlay module-page-s12"
                  onClick={() => setSelected(null)}
                  role="dialog"
                  aria-modal="true"
                  tabIndex={-1}
                  ref={enfocarAlMontar}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSelected(null);
                  }}
                >
                  <div
                    className="usuario-modal-content module-page-s13"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="module-page-s14">
                      <div>
                        <p className="module-page-s15">Ficha de Partida</p>
                        <h2 className="module-page-s16">
                          {String(selected.nombre ?? 'Partida')} (#{String(selected.idPartida)})
                        </h2>
                      </div>
                      <button
                        type="button"
                        className="btn-secondary module-page-s17"
                        onClick={() => setSelected(null)}
                        aria-label="Cerrar"
                      >
                        <CloseIcon size={16} />
                      </button>
                    </div>

                    <div className="module-page-s18">
                      <div className="module-page-s19">
                        <div>
                          <span className="module-page-s20">Estado</span>
                          <strong
                            className={
                              String(selected.estado).toLowerCase().includes('activa')
                                ? 'text-success'
                                : undefined
                            }
                          >
                            {String(selected.estado).toUpperCase()}
                          </strong>
                        </div>
                        <div>
                          <span className="module-page-s20">Límite de Jugadores</span>
                          <strong>{String(selected.limiteJugadores ?? '—')}</strong>
                        </div>
                        <div>
                          <span className="module-page-s20">Tipo</span>
                          <strong>{selected.esPrivada ? '🔒 Privada' : '🔓 Pública'}</strong>
                        </div>
                        <div>
                          <span className="module-page-s20">Anfitrión</span>
                          <strong>
                            {String(
                              selected.nicknameAnfitrion ??
                                refs.anfitriones?.find(
                                  (a) => a.idUsuario === selected.idUsuarioAnfitrion,
                                )?.nickname ??
                                `#${selected.idUsuarioAnfitrion}`,
                            )}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="module-page-s21">
                      <Link
                        to={`/missions?partida=${String(selected.idPartida)}`}
                        className="btn btn-primary module-page-link-action"
                      >
                        <SwordsIcon size={16} /> Ver misiones de esta partida
                      </Link>
                      <Link
                        to={`/stores?partida=${String(selected.idPartida)}`}
                        className="btn btn-emerald module-page-link-action"
                      >
                        <PackageIcon size={16} /> Ver tiendas de esta partida
                      </Link>
                    </div>

                    <Workflow
                      key={url(selected)}
                      resource={resource}
                      row={selected}
                      refs={refs}
                      busy={busy}
                      perform={perform}
                      onNotifyError={(msg) => setErrorAvisoModal(msg)}
                    />

                    <div className="module-page-s22">
                      <button
                        className="btn-secondary module-page-s23"
                        onClick={() => setSelected(null)}
                      >
                        Cerrar detalle
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {selected && resource === 'inventarios' && (
                <article className="inventario-detalle-article">
                  <h2>Detalle</h2>
                  <dl className="inventario-info-grid">
                    {columns.map((k) => (
                      <div key={k} className="inventario-info-card">
                        <dt className="inventario-info-label">{columnLabel(k)}</dt>
                        <dd className="inventario-info-value">{display(selected, k)}</dd>
                      </div>
                    ))}
                    {(() => {
                      const personaje = refs.personajes?.find(
                        (p) => Number(p.idPersonaje) === Number(selected.idPersonaje),
                      );
                      const clase = refs.clases?.find(
                        (c) => Number(c.idClase) === Number(personaje?.idClase),
                      );
                      const nombreClase = String(
                        clase?.nombreClase || personaje?.clase || 'Sin clase',
                      );
                      return (
                        <>
                          <div className="inventario-info-card">
                            <dt className="inventario-info-label">Dinero del personaje</dt>
                            <dd className="inventario-info-value module-page-s24">
                              <CoinIcon size={14} /> ${String(personaje?.dinero ?? 0)}
                            </dd>
                          </div>
                          <div className="inventario-info-card">
                            <dt className="inventario-info-label">Clase del personaje</dt>
                            <dd className="inventario-info-value module-page-s25">
                              <ShieldIcon size={14} /> {nombreClase}
                            </dd>
                          </div>
                        </>
                      );
                    })()}
                  </dl>
                  <Workflow
                    key={url(selected)}
                    resource={resource}
                    row={selected}
                    refs={refs}
                    busy={busy}
                    perform={perform}
                    onNotifyError={(msg) => setErrorAvisoModal(msg)}
                  />
                  <button className="btn-secondary" onClick={() => setSelected(null)}>
                    Cerrar detalle
                  </button>
                </article>
              )}
            </>
          )}
        </>
      )}
      <Modal
        isOpen={aEliminar !== null}
        title="Eliminar registro"
        message="¿Eliminar este registro?"
        confirmText="Eliminar"
        onConfirm={() => {
          const r = aEliminar;
          setAEliminar(null);
          if (!r) return;
          const deleteMsg =
            resource === 'partidas'
              ? 'Partida eliminada correctamente'
              : 'Inventario eliminado correctamente';
          void perform(() => api(url(r), 'DELETE'), deleteMsg);
        }}
        onCancel={() => setAEliminar(null)}
      />
      <NoticeModal mensaje={errorAvisoModal} onClose={() => setErrorAvisoModal(null)} />
    </section>
  );
}

function Workflow({
  resource,
  row,
  refs,
  busy,
  perform,
  onNotifyError,
}: {
  resource: Resource;
  row: Row;
  refs: Record<string, Row[]>;
  busy: boolean;
  perform: (f: () => Promise<unknown>) => Promise<void>;
  onNotifyError?: (msg: string) => void;
}) {
  const [error, setError] = useState('');
  const [mensajeVenta, setMensajeVenta] = useState<string | null>(null);
  const [object, setObject] = useState('');
  const [position, setPosition] = useState('0');
  const [characterObjects, setCharacterObjects] = useState<Row[]>([]);
  const [objetoVenta, setObjetoVenta] = useState<Row | null>(null);
  const [precioReventa, setPrecioReventa] = useState<number>(0);
  const [tiendaVenta, setTiendaVenta] = useState<string>('');
  const [preciosReventa, setPreciosReventa] = useState<Record<string | number, number>>(() => {
    try {
      const guardados = sessionStorage.getItem('precios_reventa_inventario');
      return guardados ? JSON.parse(guardados) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let active = true;
    const cargarObjetosPersonaje = async () => {
      if (resource !== 'inventarios' || !row.idPersonaje) return;
      try {
        const list = await api<Row[]>('/objetos');
        if (active) {
          setCharacterObjects(
            list.filter((obj) => Number(obj.idPersonaje) === Number(row.idPersonaje)),
          );
        }
      } catch {
        // Silencioso si no hay objetos disponibles para el personaje
      }
    };
    void cargarObjetosPersonaje();
    return () => {
      active = false;
    };
  }, [resource, row.idPersonaje, row]);

  const abrirVentaObjeto = (item: Row) => {
    const id = String(item.idObjeto);
    let finalPrice = preciosReventa[id];

    // Si aún no se generó para este objeto, se calcula una única vez
    if (typeof finalPrice !== 'number') {
      finalPrice = generarPrecioReventa(Number(item.valor) || 0);

      setPreciosReventa((prev) => {
        const updated = { ...prev, [id]: finalPrice };
        try {
          sessionStorage.setItem('precios_reventa_inventario', JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }

    setObjetoVenta(item);
    setPrecioReventa(finalPrice);
    const defaultStore =
      refs.tiendas && refs.tiendas.length > 0 ? String(refs.tiendas[0].idTienda) : '';
    setTiendaVenta(defaultStore);
  };

  if (resource === 'inventarios') {
    const objects = (row.objetos ?? []) as Row[];

    const totalCapacity = Number(row.cantidadEspacio);
    const occupiedPositions = new Set(objects.map((o) => Number(o.posicion)));
    const freePositions: number[] = [];
    for (let p = 0; p < totalCapacity; p++) {
      if (!occupiedPositions.has(p)) freePositions.push(p);
    }
    const isFull = freePositions.length === 0;
    const moveOptions = (characterObjects.length > 0 ? characterObjects : objects)
      .slice()
      .sort((a, b) =>
        String(a.nombre || label(a) || '').localeCompare(
          String(b.nombre || label(b) || ''),
          undefined,
          { sensitivity: 'base' },
        ),
      );

    return (
      <div className="inventario-modulo module-page-s26">
        <h3>Mochila / Inventario #{String(row.numInventario)}</h3>
        {mensajeVenta && (
          <p className="mensaje mensaje-exito module-page-s27" role="status">
            {mensajeVenta}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <p className="module-page-s28">
          Capacidad:{' '}
          <strong>
            {objects.length} / {totalCapacity} espacios ocupados
          </strong>{' '}
          ({freePositions.length} libres)
        </p>
        <p className="module-page-s29">
          💡 Hacé clic en cualquier objeto de la mochila para ver sus características y venderlo a
          una tienda.
        </p>

        <div className="grid-posiciones module-page-s30">
          {Array.from({ length: totalCapacity }, (_, idx) => {
            const item = objects.find((o) => Number(o.posicion) === idx);
            return (
              <div
                key={idx}
                onClick={() => {
                  if (item) {
                    abrirVentaObjeto(item);
                  }
                }}
                className={`module-page-slot ${item ? 'casillero-ocupado module-page-slot--filled' : ''}`}
                title={
                  item ? `Clic para ver detalle y vender ${label(item)}` : `Casillero #${idx} libre`
                }
              >
                <div className="module-page-s31">
                  <span>Casillero #{idx}</span>
                </div>
                {item ? (
                  <div className="module-page-s32">
                    <strong className="module-page-s33">{label(item)}</strong>
                    <div className="module-page-s34">
                      <div className="module-page-s35">
                        <CoinIcon size={12} /> ${String(item.valor)} {item.esUnico ? '(Único)' : ''}
                      </div>
                      <span className="module-page-s36">Vender ↗</span>
                    </div>
                  </div>
                ) : (
                  <span className="module-page-s37">[ Libre ]</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Mover objeto */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError('');
            const posNum = Number(position);
            if (
              occupiedPositions.has(posNum) &&
              !objects.some((o) => String(o.idObjeto) === object && Number(o.posicion) === posNum)
            ) {
              const msg = 'La posición seleccionada ya está ocupada.';
              setError(msg);
              onNotifyError?.(msg);
              return;
            }
            void perform(async () => {
              await api(`/inventarios/${row.idPersonaje}/${row.numInventario}/mover`, 'POST', {
                idObjeto: Number(object),
                posicion: posNum,
              });
              setObject('');
            });
          }}
          className="module-page-s38"
        >
          <h4 className="module-page-s39">Mover objeto en este inventario</h4>
          {isFull && (
            <p className="module-page-s40">Capacidad insuficiente: Este inventario está lleno.</p>
          )}
          <label htmlFor="select-objeto-mover" className="module-page-s41">
            Objeto del personaje
          </label>
          <select
            id="select-objeto-mover"
            required
            value={object}
            onChange={(e) => setObject(e.target.value)}
            className="module-page-s42"
          >
            <option value="">Seleccionar objeto...</option>
            {moveOptions.map((o) => (
              <option key={String(o.idObjeto)} value={String(o.idObjeto)}>
                {label(o)} (ID: #{String(o.idObjeto)}) — Inv #{String(o.numInventario ?? 1)}{' '}
                Casillero #{String(o.posicion)}
              </option>
            ))}
          </select>
          <label className="module-page-s41">
            Posición destino (0 a {totalCapacity - 1})
            <select
              required
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="module-page-s43"
            >
              <option value="">Seleccionar posición disponible</option>
              {freePositions.map((p) => (
                <option key={p} value={p}>
                  Casillero #{p} [ Libre ]
                </option>
              ))}
              {Array.from({ length: totalCapacity }, (_, idx) => idx)
                .filter((idx) => occupiedPositions.has(idx))
                .map((p) => (
                  <option key={`occ-${p}`} value={p} disabled>
                    Casillero #{p} [ Ocupado ]
                  </option>
                ))}
            </select>
          </label>
          <button className="btn-primary" disabled={busy || isFull}>
            Mover objeto
          </button>
        </form>

        {/* Modal de Detalle y Venta de Objeto al cliquear */}
        {objetoVenta && (
          <div
            className="usuario-modal-overlay"
            onClick={() => setObjetoVenta(null)}
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            ref={enfocarAlMontar}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setObjetoVenta(null);
              }
            }}
          >
            <div
              className="usuario-modal-content module-page-s44"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="module-page-s45">
                <h3 className="module-page-s46">Detalle y Venta de Objeto</h3>
                <button
                  type="button"
                  className="btn-secondary module-page-s47"
                  onClick={() => setObjetoVenta(null)}
                >
                  ✕
                </button>
              </div>

              {/* Tarjeta con formato de catalogo > tienda */}
              <div className="module-page-s48">
                {/* Arriba de todo: Tipo de item */}
                <div className="module-page-s49">
                  <span className="module-page-s50">
                    {String(objetoVenta.tipoObjeto ?? 'Objeto')}
                  </span>
                </div>

                {/* Mismo nivel: Nombre a la izquierda y Precio original a la derecha */}
                <div className="module-page-s51">
                  <strong className="module-page-s52">{label(objetoVenta)}</strong>
                  <span className="module-page-s53" title="Valor de compra original">
                    <CoinIcon size={14} /> ${String(objetoVenta.valor)}
                  </span>
                </div>

                {/* Descripción si existe */}
                {objetoVenta.descripcion ? (
                  <p className="module-page-s54">{String(objetoVenta.descripcion)}</p>
                ) : null}

                {/* Abajo: ID, Nivel, Posición, Único */}
                <div className="module-page-s55">
                  <span>#{String(objetoVenta.idObjeto)}</span>
                  <span>•</span>
                  <span>Nivel {String(objetoVenta.nivelObjeto ?? 1)}</span>
                  <span>•</span>
                  <span>Casillero #{String(objetoVenta.posicion)}</span>
                  {objetoVenta.esUnico && (
                    <>
                      <span>•</span>
                      <span className="module-page-s56">Único</span>
                    </>
                  )}
                </div>
              </div>

              {/* Valor de Reventa */}
              <div className="module-page-s57">
                <div className="module-page-s58">
                  <span className="module-page-s59">Valor de reventa:</span>
                  <span className="module-page-s60">
                    <CoinIcon size={16} /> ${precioReventa}
                  </span>
                </div>
                <p className="module-page-s61">
                  Calculado aleatoriamente entre 70% y 80% de su valor original (
                  {Math.round((precioReventa / (Number(objetoVenta.valor) || 1)) * 100)}%).
                </p>
              </div>

              {/* Selector de Tienda Receptora */}
              <label className="module-page-s62">
                Tienda receptora
                <select
                  required
                  value={tiendaVenta}
                  onChange={(e) => setTiendaVenta(e.target.value)}
                  className="module-page-s63"
                >
                  <option value="">Seleccionar tienda...</option>
                  {refs.tiendas?.map((t) => (
                    <option key={String(t.idTienda)} value={String(t.idTienda)}>
                      {label(t)} {t.claseTienda ? `(${t.claseTienda})` : ''}
                    </option>
                  ))}
                </select>
              </label>

              {/* Botón de Vender y Cancelar */}
              <div className="module-page-s64">
                <button
                  type="button"
                  className="btn-primary module-page-s65"
                  disabled={busy || !tiendaVenta}
                  onClick={() => {
                    if (!tiendaVenta) {
                      const msg = 'Debés seleccionar una tienda receptora.';
                      setError(msg);
                      onNotifyError?.(msg);
                      return;
                    }
                    void perform(async () => {
                      await api(`/objetos/${objetoVenta.idObjeto}/vender`, 'POST', {
                        idPersonaje: row.idPersonaje,
                        idTienda: Number(tiendaVenta),
                        precio: precioReventa,
                      });
                      setPreciosReventa((prev) => {
                        const updated = { ...prev };
                        delete updated[String(objetoVenta.idObjeto)];
                        try {
                          sessionStorage.setItem(
                            'precios_reventa_inventario',
                            JSON.stringify(updated),
                          );
                        } catch {}
                        return updated;
                      });
                      setMensajeVenta(
                        `¡Venta realizada con éxito! Objeto vendido por $${precioReventa}.`,
                      );
                      setObjetoVenta(null);
                    });
                  }}
                >
                  <CoinIcon size={14} /> Vender por ${precioReventa}
                </button>
                <button
                  type="button"
                  className="btn-secondary module-page-s66"
                  onClick={() => setObjetoVenta(null)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
  return null;
}
