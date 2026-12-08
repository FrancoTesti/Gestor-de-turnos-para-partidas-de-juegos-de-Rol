import type {
  ExchangeRateDTO,
  FundingProgressDTO,
  RpgDonationUnitDTO,
  RpgTierPresetDTO,
} from '../types/donation.dto';

export const DONATION_GOAL_USD = 500;
export const DONATION_BASE_UNIT_USD = 20;

interface RpgTierDefinition {
  id: 'vampiro' | 'barbaro' | 'vikingo' | 'elfo' | 'duende';
  clase: string;
  valorUsd: number;
  objetoSingular: string;
  objetoPlural: string;
  descripcionObjeto: string;
}

/**
 * Escala rolera definida en dólares absolutos (20 USD es la unidad base).
 * Los montos en ARS se infieren dinámicamente a partir de la cotización de DolarAPI.
 */
export const RPG_DONATION_TIERS_DESC: readonly RpgTierDefinition[] = [
  {
    id: 'vampiro',
    clase: 'Vampiros',
    valorUsd: 20,
    objetoSingular: 'espejo para el vampiro',
    objetoPlural: 'espejos para los vampiros',
    descripcionObjeto: 'Un espejo para el vampiro',
  },
  {
    id: 'barbaro',
    clase: 'Bárbaros',
    valorUsd: 10,
    objetoSingular: 'espada para el bárbaro',
    objetoPlural: 'espadas para los bárbaros',
    descripcionObjeto: 'Una espada para el bárbaro',
  },
  {
    id: 'vikingo',
    clase: 'Vikingos',
    valorUsd: 5,
    objetoSingular: 'escudo para el vikingo',
    objetoPlural: 'escudos para los vikingos',
    descripcionObjeto: 'Un escudo para los vikingos',
  },
  {
    id: 'elfo',
    clase: 'Elfos',
    valorUsd: 2,
    objetoSingular: 'varita mágica para el elfo',
    objetoPlural: 'varitas mágicas para los elfos',
    descripcionObjeto: 'Una varita mágica para los elfos',
  },
  {
    id: 'duende',
    clase: 'Duendes',
    valorUsd: 1,
    objetoSingular: 'monedita de oro para el duende',
    objetoPlural: 'moneditas de oro para los duendes',
    descripcionObjeto: 'Una monedita de oro para el duende',
  },
] as const;

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function decomposeIntoRpgUnits(totalUsd: number): RpgDonationUnitDTO[] {
  let restante = Math.max(0, Math.floor(totalUsd));
  const desglose: RpgDonationUnitDTO[] = [];

  for (const tier of RPG_DONATION_TIERS_DESC) {
    const cantidad = Math.floor(restante / tier.valorUsd);
    if (cantidad > 0) {
      desglose.push({
        id: tier.id,
        clase: tier.clase,
        valorUsd: tier.valorUsd,
        cantidad,
        etiqueta: `${cantidad} ${cantidad === 1 ? tier.objetoSingular : tier.objetoPlural}`,
      });
      restante -= cantidad * tier.valorUsd;
    }
  }

  return desglose;
}

export function buildRandomRpgMessage(
  totalUsd: number,
  goalUsd: number = DONATION_GOAL_USD,
  rng: () => number = Math.random,
): string {
  const safeUsd = Number.isFinite(totalUsd) && totalUsd > 0 ? totalUsd : 0;
  const indice =
    Math.floor(rng() * RPG_DONATION_TIERS_DESC.length) % RPG_DONATION_TIERS_DESC.length;
  const tier = RPG_DONATION_TIERS_DESC[indice];

  if (safeUsd >= goalUsd) {
    const comprados = Math.floor(safeUsd / tier.valorUsd);
    const metaUnidades = Math.ceil(goalUsd / tier.valorUsd);
    const objeto = comprados === 1 ? tier.objetoSingular : tier.objetoPlural;
    return `¡Meta cumplida! Ya juntamos ${comprados} ${objeto} (superamos los ${metaUnidades} de la meta de US$ ${goalUsd}) y seguimos sumando.`;
  }

  // Techo de (lo que falta / valor de la clase), porque con menos no alcanza a comprarse.
  const faltanteUsd = Math.max(0, goalUsd - safeUsd);
  const faltanUnidades = Math.max(1, Math.ceil(faltanteUsd / tier.valorUsd));
  const objetoFaltante = faltanUnidades === 1 ? tier.objetoSingular : tier.objetoPlural;
  return `Ayudanos a comprar ${faltanUnidades} ${objetoFaltante}.`;
}

export function buildRpgPresets(cotizacionVenta: number): RpgTierPresetDTO[] {
  return [...RPG_DONATION_TIERS_DESC].reverse().map((tier) => ({
    id: tier.id,
    clase: tier.clase,
    valorUsd: tier.valorUsd,
    valorArsEstimado: Math.max(1, Math.round(tier.valorUsd * cotizacionVenta)),
    objeto: tier.descripcionObjeto,
  }));
}

export function buildFundingProgress(
  totalRecaudadoArs: number,
  cotizacionActiva: ExchangeRateDTO,
  cotizacionesDisponibles: ExchangeRateDTO[],
  fuente: 'dolarapi' | 'fallback',
  rng: () => number = Math.random,
): FundingProgressDTO {
  const safeArs =
    Number.isFinite(totalRecaudadoArs) && totalRecaudadoArs > 0 ? totalRecaudadoArs : 0;
  const rateVenta = cotizacionActiva.venta > 0 ? cotizacionActiva.venta : 1;
  const totalRecaudadoUsd = round2(safeArs / rateVenta);
  const metaArs = Math.round(DONATION_GOAL_USD * rateVenta);
  const porcentaje = Math.min(100, round2((totalRecaudadoUsd / DONATION_GOAL_USD) * 100));

  return {
    metaUsd: DONATION_GOAL_USD,
    metaArs,
    unidadBaseUsd: DONATION_BASE_UNIT_USD,
    totalRecaudadoArs: round2(safeArs),
    totalRecaudadoUsd,
    porcentaje,
    metaAlcanzada: totalRecaudadoUsd >= DONATION_GOAL_USD,
    unidadesBaseVampiro: round2(totalRecaudadoUsd / DONATION_BASE_UNIT_USD),
    desgloseUnidades: decomposeIntoRpgUnits(totalRecaudadoUsd),
    mensajeAleatorio: buildRandomRpgMessage(totalRecaudadoUsd, DONATION_GOAL_USD, rng),
    presetsRoleros: buildRpgPresets(rateVenta),
    cotizacionActiva,
    cotizacionesDisponibles,
    fuenteCotizacion: fuente,
  };
}
