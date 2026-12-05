import { describe, expect, it } from 'vitest';
import {
  buildFundingProgress,
  buildRandomRpgMessage,
  buildRpgPresets,
  decomposeIntoRpgUnits,
  DONATION_BASE_UNIT_USD,
  DONATION_GOAL_USD,
} from '../services/donation.flavor';
import type { ExchangeRateDTO } from '../types/donation.dto';

const cotizacionOficial: ExchangeRateDTO = {
  casa: 'oficial',
  nombre: 'Dólar Oficial',
  compra: 1000,
  venta: 1000,
  fechaActualizacion: '2026-12-03T00:00:00Z',
};

describe('donation.flavor — DolarAPI, meta de 500 USD y unidades roleras', () => {
  it('descompone montos USD en espejos (20), espadas (10), escudos (5), varitas (2) y moneditas (1)', () => {
    expect(decomposeIntoRpgUnits(0)).toEqual([]);
    expect(decomposeIntoRpgUnits(1)).toEqual([
      {
        id: 'duende',
        clase: 'Duendes',
        valorUsd: 1,
        cantidad: 1,
        etiqueta: '1 monedita de oro para el duende',
      },
    ]);
    // 38 USD = 1 vampiro (20) + 1 bárbaro (10) + 1 vikingo (5) + 1 elfo (2) + 1 duende (1)
    expect(decomposeIntoRpgUnits(38).map((item) => [item.id, item.cantidad])).toEqual([
      ['vampiro', 1],
      ['barbaro', 1],
      ['vikingo', 1],
      ['elfo', 1],
      ['duende', 1],
    ]);
  });

  it('infiere los valores en ARS de las 5 clases desde sus valores absolutos en USD', () => {
    const presets = buildRpgPresets(1200);
    expect(presets.map((item) => [item.clase, item.valorUsd, item.valorArsEstimado])).toEqual([
      ['Duendes', 1, 1200],
      ['Elfos', 2, 2400],
      ['Vikingos', 5, 6000],
      ['Bárbaros', 10, 12000],
      ['Vampiros', 20, 24000],
    ]);
  });

  it('calcula el porcentaje sobre 500 USD (min(100, usd / 5)) y lo topa en 100% sin dejar de acumular monto', () => {
    const mitad = buildFundingProgress(
      250000,
      cotizacionOficial,
      [cotizacionOficial],
      'dolarapi',
      () => 0,
    );
    expect(mitad.metaUsd).toBe(DONATION_GOAL_USD);
    expect(mitad.metaUsd).toBe(500);
    expect(mitad.unidadBaseUsd).toBe(DONATION_BASE_UNIT_USD);
    expect(mitad.totalRecaudadoUsd).toBe(250);
    expect(mitad.porcentaje).toBe(50);
    expect(mitad.metaAlcanzada).toBe(false);
    expect(mitad.unidadesBaseVampiro).toBe(12.5);

    // 600 USD > 500 USD: la barra queda llena en 100%, pero sigue acumulando 600 USD
    const superada = buildFundingProgress(
      600000,
      cotizacionOficial,
      [cotizacionOficial],
      'dolarapi',
      () => 0,
    );
    expect(superada.totalRecaudadoUsd).toBe(600);
    expect(superada.porcentaje).toBe(100);
    expect(superada.metaAlcanzada).toBe(true);
    expect(superada.unidadesBaseVampiro).toBe(30);
  });

  it('calcula ceil(faltante / valorClase) al azar en cada recarga para armar el mensaje', () => {
    // 0 recaudado -> faltan 500 USD -> Vampiros (500 / 20 = 25 espejos)
    expect(buildRandomRpgMessage(0, 500, () => 0)).toBe(
      'Ayudanos a comprar 25 espejos para los vampiros.',
    );
    // 5 USD recaudados -> faltan 495 USD -> ceil(495 / 20) = 25 espejos (con 24 no alcanza)
    expect(buildRandomRpgMessage(5, 500, () => 0)).toBe(
      'Ayudanos a comprar 25 espejos para los vampiros.',
    );
    // 25 USD recaudados -> faltan 475 USD -> ceil(475 / 20) = 24 espejos
    expect(buildRandomRpgMessage(25, 500, () => 0)).toBe(
      'Ayudanos a comprar 24 espejos para los vampiros.',
    );
    // 499 USD recaudados -> falta 1 USD -> ceil(1 / 20) = 1 espejo (singular)
    expect(buildRandomRpgMessage(499, 500, () => 0)).toBe(
      'Ayudanos a comprar 1 espejo para el vampiro.',
    );
    // 0 recaudado -> Elfos (500 / 2 = 250 varitas mágicas)
    expect(buildRandomRpgMessage(0, 500, () => 0.65)).toBe(
      'Ayudanos a comprar 250 varitas mágicas para los elfos.',
    );
    // Meta superada (600 USD con Vampiros -> 30 espejos > 25)
    expect(buildRandomRpgMessage(600, 500, () => 0)).toContain('30 espejos para los vampiros');
  });
});
