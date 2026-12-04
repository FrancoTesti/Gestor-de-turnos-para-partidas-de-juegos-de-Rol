import type {
  DonationPreferenceResponse,
  DonationsOverview,
  DonationTitle,
  LeaderboardResponse,
  ResumenDonador,
} from '../interfaces';
import { api } from './api';

const DONACIONES_URL = '/donaciones';

export interface CreateDonationPayload {
  monto: number;
  esAnonima: boolean;
  mensaje?: string;
}

export async function getDonationsOverview(casaDolar?: string): Promise<DonationsOverview> {
  const query = casaDolar ? `?dolar=${encodeURIComponent(casaDolar)}` : '';
  return api<DonationsOverview>(`${DONACIONES_URL}${query}`);
}

export async function getDonationsLeaderboard(): Promise<LeaderboardResponse> {
  return api<LeaderboardResponse>(`${DONACIONES_URL}/leaderboard`);
}

export async function getMyDonationSummary(): Promise<ResumenDonador> {
  return api<ResumenDonador>(`${DONACIONES_URL}/mi-resumen`);
}

export async function createDonationPreference(
  payload: CreateDonationPayload,
): Promise<DonationPreferenceResponse> {
  return api<DonationPreferenceResponse>(`${DONACIONES_URL}/preferencia`, 'POST', payload);
}

export async function confirmDonation(
  idDonacion: number,
  paymentId?: string,
): Promise<{ idDonacion: number; estado: string; miResumen: ResumenDonador }> {
  return api<{ idDonacion: number; estado: string; miResumen: ResumenDonador }>(
    `${DONACIONES_URL}/${idDonacion}/confirmar`,
    'POST',
    paymentId ? { paymentId } : {},
  );
}

export async function selectDonationTitle(titulo: DonationTitle | null): Promise<ResumenDonador> {
  return api<ResumenDonador>(`${DONACIONES_URL}/mi-titulo`, 'PUT', { titulo });
}
