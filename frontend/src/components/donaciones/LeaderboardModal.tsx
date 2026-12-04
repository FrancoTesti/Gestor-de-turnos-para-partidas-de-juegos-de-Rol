import { useState } from 'react';
import type { LeaderboardEntry, LeaderboardResponse } from '../../interfaces';
import { enfocarAlMontar } from '../../hooks/enfocarAlMontar';
import { CloseIcon, TrophyIcon } from '../ui';
import { Loading } from '../ui/Loading';
import { DonorTitleBadge } from './DonorTitleBadge';

export interface LeaderboardModalProps {
  isOpen: boolean;
  cargando: boolean;
  error: string | null;
  leaderboard: LeaderboardResponse | null;
  onClose: () => void;
}

type TabLeaderboard = 'cantidad' | 'monto';

const formatCurrency = (monto: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(monto);

function renderRoles(entry: LeaderboardEntry) {
  if (!entry.esAnfitrion && !entry.esJugador) {
    return <span className="badge badge-usuario">Usuario</span>;
  }
  return (
    <>
      {entry.esAnfitrion && <span className="badge badge-anfitrion">Anfitrión</span>}
      {entry.esJugador && <span className="badge badge-jugador">Jugador</span>}
    </>
  );
}

export function LeaderboardModal({
  isOpen,
  cargando,
  error,
  leaderboard,
  onClose,
}: LeaderboardModalProps) {
  const [tab, setTab] = useState<TabLeaderboard>('cantidad');

  if (!isOpen) return null;

  const filas =
    tab === 'cantidad' ? (leaderboard?.porCantidad ?? []) : (leaderboard?.porMonto ?? []);

  return (
    <div
      ref={enfocarAlMontar}
      tabIndex={-1}
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-modal-title"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        className="modal-content leaderboard-modal-content"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="leaderboard-modal-title" className="leaderboard-modal-title">
            <TrophyIcon size={20} /> Leaderboard de Donadores
          </h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Cerrar leaderboard"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="leaderboard-tabs" role="tablist" aria-label="Tipo de ranking">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'cantidad'}
            className={tab === 'cantidad' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('cantidad')}
          >
            Por cantidad de donaciones
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'monto'}
            className={tab === 'monto' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('monto')}
          >
            Por monto total donado
          </button>
        </div>

        <div className="leaderboard-body">
          {cargando ? (
            <Loading message="Cargando ranking de donadores..." />
          ) : error ? (
            <p className="mensaje-error" role="alert">
              {error}
            </p>
          ) : filas.length === 0 ? (
            <p className="leaderboard-empty">
              Todavía no hay donadores públicos registrados en el ranking.
            </p>
          ) : (
            <div className="tabla-scroll">
              <table className="app-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Donador</th>
                    <th>Roles y Título</th>
                    <th>{tab === 'cantidad' ? 'Donaciones' : 'Total Donado'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((entry, index) => (
                    <tr key={entry.idUsuario}>
                      <td className="leaderboard-rank">#{index + 1}</td>
                      <td className="leaderboard-user">{entry.nickname}</td>
                      <td>
                        <div className="donador-badges-row">
                          {renderRoles(entry)}
                          <DonorTitleBadge titulo={entry.tituloDonador} />
                        </div>
                      </td>
                      <td className="leaderboard-metric tabular-nums">
                        {tab === 'cantidad'
                          ? `${entry.cantidadDonaciones} ${entry.cantidadDonaciones === 1 ? 'donación' : 'donaciones'}`
                          : formatCurrency(entry.montoTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
