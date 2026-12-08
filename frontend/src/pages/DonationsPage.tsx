import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { useUser } from '../context/UserContext';
import { useCarga } from '../hooks/useCarga';
import { CheckIcon, HeartIcon, NoticeModal, TrophyIcon } from '../components/ui';
import { Loading } from '../components/ui/Loading';
import { DonorTitleBadge } from '../components/donaciones/DonorTitleBadge';
import { LeaderboardModal } from '../components/donaciones/LeaderboardModal';
import {
  confirmDonation,
  createDonationPreference,
  getDonationsLeaderboard,
  getDonationsOverview,
  selectDonationTitle,
} from '../services/donation.service';
import type {
  DonacionPublica,
  DonationPreferenceResponse,
  DonationTitle,
  LeaderboardResponse,
  RpgTierPreset,
} from '../interfaces';
import './DonationsPage.css';

const TEXTO_MISION_INDIE =
  'Somos una organización de desarrollo indie, que detectó una necesidad, la gente no sabe cómo organizar sus partidas en juegos de rol como Dungeon and Dragons & Path Finder. Como creemos en la ávida imaginación de cada uno de nuestros usuarios, estamos seguros de que tan sólo algo que les ayude a retener historias fantásticas, les dará resultados maravillosos';

const RANGOS_TITULOS: ReadonlyArray<{
  titulo: DonationTitle;
  requisito: string;
}> = [
  { titulo: 'Plebeyo', requisito: 'Menos de $1.000' },
  { titulo: 'Mecenas', requisito: 'Menos de $3.000' },
  { titulo: 'Artesano', requisito: 'Menos de $5.000' },
  { titulo: 'Pícaro', requisito: 'Menos de $10.000' },
  { titulo: 'Magnate', requisito: '$10.000 o más' },
];

type MonedaVista = 'usd' | 'ars';

const donationFormSchema = z.object({
  monto: z
    .string()
    .trim()
    .min(1, 'Ingresá un monto para donar.')
    .refine(
      (valor) => {
        const numero = Number(valor);
        return Number.isFinite(numero) && numero > 0;
      },
      { message: 'El monto debe ser un número mayor a 0.' },
    )
    .refine((valor) => Number(valor) <= 10_000_000, {
      message: 'El monto no puede superar $10.000.000.',
    }),
  mensaje: z.string().trim().max(240, 'El mensaje no puede superar los 240 caracteres.'),
});

type ErroresDonacion = Partial<Record<'monto' | 'mensaje', string>>;

const arsFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

function formatArs(monto: number): string {
  return arsFormatter.format(monto);
}

function formatUsd(monto: number): string {
  return `US${usdFormatter.format(monto)}`;
}

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return dateFormatter.format(parsed);
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function renderDonadorRoles(donacion: DonacionPublica) {
  if (!donacion.esAnfitrion && !donacion.esJugador) {
    return <span className="badge badge-usuario">Usuario</span>;
  }
  return (
    <>
      {donacion.esAnfitrion && <span className="badge badge-anfitrion">Anfitrión</span>}
      {donacion.esJugador && <span className="badge badge-jugador">Jugador</span>}
    </>
  );
}

export function DonationsPage() {
  const { usuarioLogueado, refrescarSesion } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();

  // Selector de visualización: valor base en USD o convertido a ARS según cotización de DolarAPI.
  const [monedaVista, setMonedaVista] = useState<MonedaVista>('usd');
  const [casaDolar, setCasaDolar] = useState('oficial');

  const cargarOverview = useCallback(async () => getDonationsOverview(casaDolar), [casaDolar]);
  const overview = useCarga(cargarOverview);

  const [monto, setMonto] = useState('1500');
  const [claseElegida, setClaseElegida] = useState<RpgTierPreset | null>(null);
  const [esAnonima, setEsAnonima] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [erroresCampo, setErroresCampo] = useState<ErroresDonacion>({});
  const [enviando, setEnviando] = useState(false);
  const [confirmandoSandbox, setConfirmandoSandbox] = useState(false);
  const [actualizandoTitulo, setActualizandoTitulo] = useState(false);
  const [preferenciaPendiente, setPreferenciaPendiente] = useState<
    (DonationPreferenceResponse & { monto: number }) | null
  >(null);
  const [aviso, setAviso] = useState('');
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Estado del modal de Leaderboard
  const [leaderboardAbierto, setLeaderboardAbierto] = useState(false);
  const [leaderboardCargando, setLeaderboardCargando] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardResponse | null>(null);

  const retornoProcesadoRef = useRef(false);

  // Al volver desde Mercado Pago (?mp_status=approved&donation_id=...&payment_id=...)
  useEffect(() => {
    const mpStatus = searchParams.get('mp_status');
    const donationIdRaw = searchParams.get('donation_id');
    const paymentId = searchParams.get('payment_id') ?? searchParams.get('collection_id');
    if (!mpStatus || !donationIdRaw || retornoProcesadoRef.current) return;

    const donationId = Number(donationIdRaw);
    if (!Number.isInteger(donationId) || donationId <= 0) return;

    retornoProcesadoRef.current = true;
    let cancelled = false;

    const procesarRetorno = async () => {
      try {
        if (mpStatus === 'approved') {
          await confirmDonation(donationId, paymentId ?? undefined);
          if (cancelled) return;
          await refrescarSesion();
          overview.recargar();
          setAviso('¡Gracias por tu donación! Tu aporte fue confirmado con Mercado Pago.');
        } else if (mpStatus === 'pending') {
          setAviso('Tu pago en Mercado Pago quedó pendiente de acreditación.');
        } else {
          setErrorModal('El pago en Mercado Pago no se completó o fue cancelado.');
        }
      } catch (error) {
        if (!cancelled) {
          setErrorModal(
            getErrorMessage(error, 'No se pudo confirmar la donación devuelta por Mercado Pago.'),
          );
        }
      } finally {
        if (!cancelled) {
          setSearchParams({}, { replace: true });
        }
      }
    };

    void procesarRetorno();
    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, refrescarSesion, overview]);

  const abrirLeaderboard = async () => {
    setLeaderboardAbierto(true);
    setLeaderboardCargando(true);
    setLeaderboardError(null);
    try {
      const data = await getDonationsLeaderboard();
      setLeaderboardData(data);
    } catch (error) {
      setLeaderboardError(getErrorMessage(error, 'No se pudo cargar el leaderboard de donadores.'));
    } finally {
      setLeaderboardCargando(false);
    }
  };

  const handleCambioMonedaDropdown = (valor: string) => {
    const [moneda, casa] = valor.split(':');
    if (moneda === 'usd' || moneda === 'ars') {
      setMonedaVista(moneda);
    }
    if (casa && casa !== casaDolar) {
      setCasaDolar(casa);
    }
  };

  const handleElegirPresetRolero = (preset: RpgTierPreset) => {
    setClaseElegida(preset);
    setMonto(String(preset.valorArsEstimado));
    setErroresCampo((prev) => ({ ...prev, monto: undefined }));
  };

  const handleCrearPreferencia = async (event: FormEvent) => {
    event.preventDefault();
    setAviso('');
    setErrorModal(null);

    const parsed = donationFormSchema.safeParse({ monto, mensaje });
    if (!parsed.success) {
      const nuevosErrores: ErroresDonacion = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0];
        if ((campo === 'monto' || campo === 'mensaje') && !nuevosErrores[campo]) {
          nuevosErrores[campo] = issue.message;
        }
      }
      setErroresCampo(nuevosErrores);
      return;
    }

    setErroresCampo({});
    setEnviando(true);
    try {
      const preferencia = await createDonationPreference({
        monto: Number(parsed.data.monto),
        esAnonima,
        mensaje: parsed.data.mensaje || undefined,
      });

      if (!preferencia.modoSimulacion && preferencia.initPoint) {
        window.location.assign(preferencia.initPoint);
        return;
      }

      setPreferenciaPendiente({ ...preferencia, monto: Number(parsed.data.monto) });
      setAviso(
        'Preferencia de Mercado Pago generada en modo sandbox local. Confirmá el pago de prueba para acreditar tu donación.',
      );
    } catch (error) {
      setErrorModal(getErrorMessage(error, 'No se pudo iniciar la donación con Mercado Pago.'));
    } finally {
      setEnviando(false);
    }
  };

  const handleConfirmarSandbox = async () => {
    if (!preferenciaPendiente) return;
    setConfirmandoSandbox(true);
    setErrorModal(null);
    try {
      await confirmDonation(preferenciaPendiente.idDonacion);
      setPreferenciaPendiente(null);
      setMensaje('');
      await refrescarSesion();
      overview.recargar();
      setAviso('¡Donación confirmada! Ya podés elegir tus títulos de donador desbloqueados.');
    } catch (error) {
      setErrorModal(getErrorMessage(error, 'No se pudo confirmar la donación de prueba.'));
    } finally {
      setConfirmandoSandbox(false);
    }
  };

  const handleSeleccionarTitulo = async (titulo: DonationTitle | null) => {
    setActualizandoTitulo(true);
    setErrorModal(null);
    setAviso('');
    try {
      await selectDonationTitle(titulo);
      await refrescarSesion();
      overview.recargar();
      setAviso(
        titulo
          ? `Título "${titulo}" aplicado a tu perfil y Dashboard.`
          : 'Se quitó tu título de donador visible.',
      );
    } catch (error) {
      setErrorModal(getErrorMessage(error, 'No se pudo actualizar tu título de donador.'));
    } finally {
      setActualizandoTitulo(false);
    }
  };

  const resumen = overview.datos?.miResumen ?? null;
  const donadores = overview.datos?.donadores ?? [];
  const progreso = overview.datos?.progresoMeta ?? null;
  const tituloActivo = usuarioLogueado?.tituloDonador ?? resumen?.tituloActual ?? null;

  const valorDropdown = `${monedaVista}:${casaDolar}`;
  const cotizacionesDisponibles = progreso?.cotizacionesDisponibles ?? [];

  return (
    <section className="donations-page">
      <NoticeModal
        titulo="Donaciones"
        tipo="error"
        mensaje={errorModal}
        onClose={() => setErrorModal(null)}
      />

      <LeaderboardModal
        isOpen={leaderboardAbierto}
        cargando={leaderboardCargando}
        error={leaderboardError}
        leaderboard={leaderboardData}
        onClose={() => setLeaderboardAbierto(false)}
      />

      <header className="donations-hero bento-card">
        <div className="donations-hero-top">
          <div>
            <p className="donations-eyebrow">Apoyo a la comunidad indie</p>
            <h1>Donaciones</h1>
          </div>
          <button type="button" className="btn-primary" onClick={abrirLeaderboard}>
            <TrophyIcon size={16} /> Ver Leaderboard
          </button>
        </div>

        <p className="donations-manifesto">{TEXTO_MISION_INDIE}</p>

        <div className="donations-hero-meta">
          <span className="badge badge-info">API Mercado Pago</span>
          <span className="badge badge-success">DolarAPI en vivo</span>
          {tituloActivo && <DonorTitleBadge titulo={tituloActivo} />}
        </div>
      </header>

      {/* Meta comunitaria de US$ 50 + DolarAPI + Mensaje aleatorio rolero */}
      {progreso && (
        <article className="bento-card donations-goal-card">
          <div className="donations-goal-header">
            <div>
              <p className="donations-eyebrow">Objetivo comunitario · Base en dólares</p>
              <h2>
                Meta de financiamiento: {formatUsd(progreso.metaUsd)}{' '}
                {progreso.metaAlcanzada && (
                  <span className="badge badge-success">¡Meta alcanzada!</span>
                )}
              </h2>
            </div>

            <div className="donations-currency-control">
              <label htmlFor="donacion-moneda-select" className="donations-currency-label">
                Ver valores en
              </label>
              <select
                id="donacion-moneda-select"
                className="donations-currency-select"
                value={valorDropdown}
                onChange={(event) => handleCambioMonedaDropdown(event.target.value)}
              >
                <option value={`usd:${casaDolar}`}>
                  $ USD (Dólar — ref. {progreso.cotizacionActiva.nombre})
                </option>
                {cotizacionesDisponibles.map((rate) => (
                  <option key={rate.casa} value={`ars:${rate.casa}`}>
                    $ ARS ({rate.nombre})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="donations-goal-metrics">
            <div className="donations-goal-amount tabular-nums">
              <strong>
                {monedaVista === 'usd'
                  ? formatUsd(progreso.totalRecaudadoUsd)
                  : formatArs(progreso.totalRecaudadoArs)}
              </strong>{' '}
              <span className="donations-goal-target">
                de{' '}
                {monedaVista === 'usd' ? formatUsd(progreso.metaUsd) : formatArs(progreso.metaArs)}
              </span>
            </div>
            <span className="badge badge-info tabular-nums">
              {progreso.porcentaje.toFixed(0)}%
              {progreso.metaAlcanzada ? ' · ¡Seguimos juntando!' : ''}
            </span>
          </div>

          <progress
            className={`donations-goal-progress ${progreso.metaAlcanzada ? 'is-complete' : ''}`}
            value={progreso.porcentaje}
            max={100}
            aria-label={`Progreso de meta comunitaria: ${progreso.porcentaje}%`}
          />

          <p className="donations-rate-note">
            Valuación {progreso.cotizacionActiva.nombre} (
            {progreso.fuenteCotizacion === 'dolarapi' ? 'DolarAPI' : 'Respaldo local'}):{' '}
            <strong className="tabular-nums">
              US$ 1 = {formatArs(progreso.cotizacionActiva.venta)} ARS
            </strong>{' '}
            · Valor absoluto en dólares: {formatUsd(progreso.totalRecaudadoUsd)} /{' '}
            {formatUsd(progreso.metaUsd)} (≈ {formatArs(progreso.totalRecaudadoArs)} /{' '}
            {formatArs(progreso.metaArs)} ARS)
          </p>

          <div className="donations-flavor-box" role="status">
            <div className="donations-flavor-top">
              <p className="donations-flavor-message">{progreso.mensajeAleatorio}</p>
              <button type="button" className="btn-secondary btn-small" onClick={overview.recargar}>
                Otro mensaje del tesorero
              </button>
            </div>

            <div className="donations-flavor-units">
              <span className="badge badge-donador-picaro tabular-nums">
                Unidad base (US$ {progreso.unidadBaseUsd} · Espejo vampírico):{' '}
                {progreso.unidadesBaseVampiro}x
              </span>
              {progreso.desgloseUnidades.map((unidad) => (
                <span key={unidad.id} className="badge badge-usuario">
                  {unidad.etiqueta}
                </span>
              ))}
            </div>
          </div>
        </article>
      )}

      {aviso && (
        <p className="donations-aviso" role="status">
          {aviso}
        </p>
      )}

      {overview.error && (
        <div className="empty-state" role="alert">
          <p>{overview.error}</p>
          <button type="button" className="btn-secondary" onClick={overview.recargar}>
            Reintentar
          </button>
        </div>
      )}

      <div className="donations-grid">
        {/* Formulario de donación con Mercado Pago */}
        <article className="bento-card donations-card">
          <div className="donations-card-header">
            <h2>
              <HeartIcon size={18} /> Realizar una donación
            </h2>
            <p className="donations-card-subtitle">
              Elegí una clase rolera (valores absolutos en USD, convertidos automáticamente a ARS
              con DolarAPI) o ingresá el monto que quieras en pesos.
            </p>
          </div>

          {progreso && (
            <div
              className="donations-rpg-presets"
              role="group"
              aria-label="Clases roleras de donación"
            >
              {progreso.presetsRoleros.map((preset) => {
                const seleccionado = Number(monto) === preset.valorArsEstimado;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`donations-rpg-preset ${seleccionado ? 'is-active' : ''}`}
                    onClick={() => handleElegirPresetRolero(preset)}
                  >
                    <span className="donations-rpg-preset-class">{preset.clase}</span>
                    <strong className="donations-rpg-preset-price tabular-nums">
                      {monedaVista === 'usd'
                        ? `US$ ${preset.valorUsd}`
                        : formatArs(preset.valorArsEstimado)}
                    </strong>
                    <span className="donations-rpg-preset-item">{preset.objeto}</span>
                    <span className="donations-rpg-preset-sub tabular-nums">
                      {monedaVista === 'usd'
                        ? `≈ ${formatArs(preset.valorArsEstimado)}`
                        : `US$ ${preset.valorUsd}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {claseElegida && (
            <p className="donations-preset-preview">
              Aporte seleccionado: <strong>{claseElegida.objeto}</strong> (US${' '}
              {claseElegida.valorUsd} ≈ {formatArs(claseElegida.valorArsEstimado)} ARS)
            </p>
          )}

          <form className="app-form donations-form" onSubmit={handleCrearPreferencia} noValidate>
            <div className="donations-field">
              <label htmlFor="donacion-monto">Monto en ARS ($)</label>
              <input
                id="donacion-monto"
                type="number"
                min={1}
                step="any"
                value={monto}
                onChange={(event) => {
                  setMonto(event.target.value);
                  setClaseElegida(null);
                  setErroresCampo((prev) => ({ ...prev, monto: undefined }));
                }}
                placeholder="Ej. 1500"
              />
              {erroresCampo.monto && (
                <span className="campo-error" role="alert">
                  {erroresCampo.monto}
                </span>
              )}
            </div>

            <div className="donations-field">
              <label htmlFor="donacion-mensaje">Mensaje opcional</label>
              <textarea
                id="donacion-mensaje"
                rows={2}
                maxLength={240}
                value={mensaje}
                onChange={(event) => {
                  setMensaje(event.target.value);
                  setErroresCampo((prev) => ({ ...prev, mensaje: undefined }));
                }}
                placeholder="Dejá unas palabras para el equipo o para el muro de donadores..."
              />
              {erroresCampo.mensaje && (
                <span className="campo-error" role="alert">
                  {erroresCampo.mensaje}
                </span>
              )}
            </div>

            <label className="donations-checkbox">
              <input
                type="checkbox"
                checked={esAnonima}
                onChange={(event) => setEsAnonima(event.target.checked)}
              />
              <span>Donar de forma anónima (no aparecer en el muro ni en el leaderboard)</span>
            </label>

            <button type="submit" className="btn-primary donations-submit" disabled={enviando}>
              {enviando ? 'Conectando con Mercado Pago...' : 'Donar con Mercado Pago'}
            </button>
          </form>

          {preferenciaPendiente && (
            <div className="donations-sandbox-box" role="region" aria-label="Confirmación sandbox">
              <p className="donations-sandbox-title">Checkout Mercado Pago (Sandbox Local)</p>
              <p className="donations-sandbox-desc">
                Preferencia <code>{preferenciaPendiente.preferenceId}</code> lista por{' '}
                <strong>{formatArs(preferenciaPendiente.monto)}</strong>.
              </p>
              <div className="donations-sandbox-actions">
                <button
                  type="button"
                  className="btn-emerald"
                  disabled={confirmandoSandbox}
                  onClick={handleConfirmarSandbox}
                >
                  {confirmandoSandbox
                    ? 'Confirmando pago...'
                    : 'Confirmar pago de prueba (Sandbox)'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={confirmandoSandbox}
                  onClick={() => setPreferenciaPendiente(null)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </article>

        {/* Títulos para presumir */}
        <article className="bento-card donations-card">
          <div className="donations-card-header">
            <h2>Títulos para presumir</h2>
            <p className="donations-card-subtitle">
              Precondición: haber realizado al menos una donación. Podés lucir cualquiera de tus
              títulos desbloqueados junto a tu rol en el Dashboard y en tu Perfil.
            </p>
          </div>

          {overview.cargando ? (
            <Loading message="Cargando tus títulos..." />
          ) : (
            <>
              <div className="donations-summary-bar">
                <div className="donations-summary-stat">
                  <span>Total donado</span>
                  <strong className="tabular-nums">{formatArs(resumen?.totalDonado ?? 0)}</strong>
                </div>
                <div className="donations-summary-stat">
                  <span>Donaciones aprobadas</span>
                  <strong className="tabular-nums">{resumen?.cantidadDonaciones ?? 0}</strong>
                </div>
              </div>

              <ul className="donations-tiers-list">
                {RANGOS_TITULOS.map(({ titulo, requisito }) => {
                  const desbloqueado = resumen?.titulosDisponibles.includes(titulo) ?? false;
                  const seleccionado = tituloActivo === titulo;
                  return (
                    <li
                      key={titulo}
                      className={`donations-tier-item ${desbloqueado ? 'is-unlocked' : 'is-locked'} ${seleccionado ? 'is-selected' : ''}`}
                    >
                      <div className="donations-tier-info">
                        <DonorTitleBadge titulo={titulo} />
                        <span className="donations-tier-req">{requisito}</span>
                      </div>

                      {desbloqueado ? (
                        <button
                          type="button"
                          className={
                            seleccionado ? 'btn-emerald btn-small' : 'btn-secondary btn-small'
                          }
                          disabled={actualizandoTitulo || seleccionado}
                          onClick={() => void handleSeleccionarTitulo(titulo)}
                        >
                          {seleccionado ? (
                            <>
                              <CheckIcon size={14} /> Activo
                            </>
                          ) : (
                            'Elegir título'
                          )}
                        </button>
                      ) : (
                        <span className="donations-tier-locked-label">Bloqueado</span>
                      )}
                    </li>
                  );
                })}
              </ul>

              {tituloActivo && (
                <button
                  type="button"
                  className="btn-secondary btn-small donations-clear-title"
                  disabled={actualizandoTitulo}
                  onClick={() => void handleSeleccionarTitulo(null)}
                >
                  Quitar título visible
                </button>
              )}
            </>
          )}
        </article>
      </div>

      {/* Muro de Nuestros Donadores */}
      <article className="bento-card donations-wall">
        <div className="donations-wall-header">
          <div>
            <h2>Nuestros Donadores</h2>
            <p className="donations-card-subtitle">
              Personas que decidieron apoyar el proyecto de forma no anónima.
            </p>
          </div>
          <span className="badge badge-info tabular-nums">
            {donadores.length} {donadores.length === 1 ? 'donación pública' : 'donaciones públicas'}
          </span>
        </div>

        {overview.cargando ? (
          <Loading message="Cargando donadores..." />
        ) : donadores.length === 0 ? (
          <div className="empty-state">
            <p>Todavía no hay donadores públicos registrados. ¡Sé el primero en apoyar la causa!</p>
          </div>
        ) : (
          <ul className="donations-wall-list">
            {donadores.map((donacion) => (
              <li key={donacion.idDonacion} className="donador-item">
                <div className="donador-item-top">
                  <div className="donador-item-identity">
                    <strong className="donador-nickname">@{donacion.nickname}</strong>
                    <div className="donador-badges-row">
                      {renderDonadorRoles(donacion)}
                      <DonorTitleBadge titulo={donacion.tituloDonador} />
                    </div>
                  </div>
                  <div className="donador-item-amount tabular-nums">
                    {formatArs(donacion.monto)}
                  </div>
                </div>
                {donacion.mensaje && <p className="donador-mensaje">“{donacion.mensaje}”</p>}
                <span className="donador-fecha">{formatDate(donacion.fecha)}</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}
