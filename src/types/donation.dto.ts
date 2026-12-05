import type { EstadoDonacion } from '../entities/Donation.entity';

export const DONATION_TITLES = ['Plebeyo', 'Mecenas', 'Artesano', 'Pícaro', 'Magnate'] as const;

export type DonationTitle = (typeof DONATION_TITLES)[number];

export interface DonationPublicDTO {
  idDonacion: number;
  idUsuario: number;
  nickname: string;
  nombreUsuario: string;
  imagen: string;
  esAnfitrion: boolean;
  esJugador: boolean;
  tituloDonador: string | null;
  monto: number;
  mensaje: string;
  estado: EstadoDonacion;
  fecha: string;
}

export interface LeaderboardEntryDTO {
  idUsuario: number;
  nickname: string;
  nombreUsuario: string;
  esAnfitrion: boolean;
  esJugador: boolean;
  tituloDonador: string | null;
  cantidadDonaciones: number;
  montoTotal: number;
}

export interface LeaderboardResponseDTO {
  porCantidad: LeaderboardEntryDTO[];
  porMonto: LeaderboardEntryDTO[];
}

export interface DonorSummaryDTO {
  totalDonado: number;
  cantidadDonaciones: number;
  tituloMaximo: DonationTitle | null;
  titulosDisponibles: DonationTitle[];
  tituloActual: string | null;
}

export interface ExchangeRateDTO {
  casa: string;
  nombre: string;
  compra: number;
  venta: number;
  fechaActualizacion: string;
}

export interface RpgDonationUnitDTO {
  id: 'vampiro' | 'barbaro' | 'vikingo' | 'elfo' | 'duende';
  clase: string;
  valorUsd: number;
  cantidad: number;
  etiqueta: string;
}

export interface RpgTierPresetDTO {
  id: 'vampiro' | 'barbaro' | 'vikingo' | 'elfo' | 'duende';
  clase: string;
  valorUsd: number;
  valorArsEstimado: number;
  objeto: string;
}

export interface FundingProgressDTO {
  metaUsd: number;
  metaArs: number;
  unidadBaseUsd: number;
  totalRecaudadoArs: number;
  totalRecaudadoUsd: number;
  porcentaje: number;
  metaAlcanzada: boolean;
  unidadesBaseVampiro: number;
  desgloseUnidades: RpgDonationUnitDTO[];
  mensajeAleatorio: string;
  presetsRoleros: RpgTierPresetDTO[];
  cotizacionActiva: ExchangeRateDTO;
  cotizacionesDisponibles: ExchangeRateDTO[];
  fuenteCotizacion: 'dolarapi' | 'fallback';
}

export interface DonationsOverviewDTO {
  donadores: DonationPublicDTO[];
  miResumen: DonorSummaryDTO;
  mercadoPagoConfigurado: boolean;
  progresoMeta: FundingProgressDTO;
}

export interface DonationPreferenceResponseDTO {
  idDonacion: number;
  preferenceId: string;
  initPoint: string;
  modoSimulacion: boolean;
}
