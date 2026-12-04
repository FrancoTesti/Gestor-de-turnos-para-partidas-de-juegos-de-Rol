import { DONATION_TITLES, type DonationTitle } from '../types/donation.dto';

export interface DonationTierRule {
  titulo: DonationTitle;
  descripcion: string;
  minimoInclusivo: number;
  maximoExclusivo: number | null;
}

/**
 * Reglas de títulos por donaciones acumuladas (en pesos ARS).
 * Precondición: el usuario debe haber realizado al menos una donación aprobada (> $0).
 *  - Plebeyo: menos de $1000
 *  - Mecenas: menos de $3000 ($1000 a $2999.99)
 *  - Artesano: menos de $5000 ($3000 a $4999.99)
 *  - Pícaro: menos de $10000 ($5000 a $9999.99)
 *  - Magnate: más o igual de $10000
 */
export const DONATION_TIER_RULES: readonly DonationTierRule[] = [
  {
    titulo: 'Plebeyo',
    descripcion: 'Menos de $1.000',
    minimoInclusivo: 0,
    maximoExclusivo: 1000,
  },
  {
    titulo: 'Mecenas',
    descripcion: 'Desde $1.000 hasta menos de $3.000',
    minimoInclusivo: 1000,
    maximoExclusivo: 3000,
  },
  {
    titulo: 'Artesano',
    descripcion: 'Desde $3.000 hasta menos de $5.000',
    minimoInclusivo: 3000,
    maximoExclusivo: 5000,
  },
  {
    titulo: 'Pícaro',
    descripcion: 'Desde $5.000 hasta menos de $10.000',
    minimoInclusivo: 5000,
    maximoExclusivo: 10000,
  },
  {
    titulo: 'Magnate',
    descripcion: '$10.000 o más',
    minimoInclusivo: 10000,
    maximoExclusivo: null,
  },
] as const;

export function highestDonationTitle(totalDonado: number): DonationTitle | null {
  if (!Number.isFinite(totalDonado) || totalDonado <= 0) return null;
  if (totalDonado < 1000) return 'Plebeyo';
  if (totalDonado < 3000) return 'Mecenas';
  if (totalDonado < 5000) return 'Artesano';
  if (totalDonado < 10000) return 'Pícaro';
  return 'Magnate';
}

export function unlockedDonationTitles(totalDonado: number): DonationTitle[] {
  const maximo = highestDonationTitle(totalDonado);
  if (!maximo) return [];
  const indiceMaximo = DONATION_TITLES.indexOf(maximo);
  return DONATION_TITLES.slice(0, indiceMaximo + 1);
}

export function canUseDonationTitle(totalDonado: number, titulo: DonationTitle): boolean {
  return unlockedDonationTitles(totalDonado).includes(titulo);
}
