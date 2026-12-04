import type { ExchangeRateDTO } from '../types/donation.dto';

export interface ExchangeRateSnapshot {
  cotizaciones: ExchangeRateDTO[];
  fuente: 'dolarapi' | 'fallback';
}

export interface ExchangeRateGateway {
  getRates(): Promise<ExchangeRateSnapshot>;
}

const DOLAR_API_URL = 'https://dolarapi.com/v1/dolares';
const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;

const ALLOWED_CASAS = new Set(['oficial', 'blue', 'bolsa', 'contadoconliqui', 'tarjeta']);

const FALLBACK_RATES: readonly ExchangeRateDTO[] = [
  {
    casa: 'oficial',
    nombre: 'Dólar Oficial',
    compra: 1050,
    venta: 1100,
    fechaActualizacion: 'fallback',
  },
  {
    casa: 'blue',
    nombre: 'Dólar Blue',
    compra: 1200,
    venta: 1230,
    fechaActualizacion: 'fallback',
  },
  {
    casa: 'bolsa',
    nombre: 'Dólar MEP (Bolsa)',
    compra: 1160,
    venta: 1180,
    fechaActualizacion: 'fallback',
  },
  {
    casa: 'contadoconliqui',
    nombre: 'Dólar CCL',
    compra: 1180,
    venta: 1200,
    fechaActualizacion: 'fallback',
  },
  {
    casa: 'tarjeta',
    nombre: 'Dólar Tarjeta',
    compra: 1365,
    venta: 1430,
    fechaActualizacion: 'fallback',
  },
];

interface RawDolarApiItem {
  casa?: unknown;
  nombre?: unknown;
  compra?: unknown;
  venta?: unknown;
  fechaActualizacion?: unknown;
}

const DISPLAY_NAME_BY_CASA: Record<string, string> = {
  oficial: 'Dólar Oficial',
  blue: 'Dólar Blue',
  bolsa: 'Dólar MEP (Bolsa)',
  contadoconliqui: 'Dólar CCL',
  tarjeta: 'Dólar Tarjeta',
};

function parseRates(raw: unknown): ExchangeRateDTO[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ExchangeRateDTO[] = [];

  for (const item of raw as RawDolarApiItem[]) {
    const casa = typeof item?.casa === 'string' ? item.casa.toLowerCase() : '';
    if (!ALLOWED_CASAS.has(casa)) continue;

    const venta = Number(item.venta);
    const compra = Number(item.compra ?? venta);
    if (!Number.isFinite(venta) || venta <= 0) continue;

    parsed.push({
      casa,
      nombre:
        DISPLAY_NAME_BY_CASA[casa] ??
        (typeof item.nombre === 'string' && item.nombre.trim() ? item.nombre.trim() : casa),
      compra: Number.isFinite(compra) && compra > 0 ? compra : venta,
      venta,
      fechaActualizacion:
        typeof item.fechaActualizacion === 'string'
          ? item.fechaActualizacion
          : new Date().toISOString(),
    });
  }

  return parsed;
}

/**
 * Cliente HTTP para DolarAPI (https://dolarapi.com/v1/dolares) con caché TTL en memoria
 * y timeout con AbortController. Si la API externa falla, devuelve valores de respaldo
 * para no interrumpir la experiencia de donaciones.
 */
export class DolarApiClient implements ExchangeRateGateway {
  private cache: { expiresAt: number; snapshot: ExchangeRateSnapshot } | null = null;

  async getRates(): Promise<ExchangeRateSnapshot> {
    const now = Date.now();
    if (this.cache && this.cache.expiresAt > now) {
      return this.cache.snapshot;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(DOLAR_API_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) {
        return this.fallbackSnapshot();
      }
      const data: unknown = await response.json();
      const cotizaciones = parseRates(data);
      if (cotizaciones.length === 0) {
        return this.fallbackSnapshot();
      }

      const snapshot: ExchangeRateSnapshot = { cotizaciones, fuente: 'dolarapi' };
      this.cache = { expiresAt: now + CACHE_TTL_MS, snapshot };
      return snapshot;
    } catch {
      return this.fallbackSnapshot();
    } finally {
      clearTimeout(timer);
    }
  }

  private fallbackSnapshot(): ExchangeRateSnapshot {
    if (this.cache) return this.cache.snapshot;
    return {
      cotizaciones: FALLBACK_RATES.map((rate) => ({ ...rate })),
      fuente: 'fallback',
    };
  }
}
