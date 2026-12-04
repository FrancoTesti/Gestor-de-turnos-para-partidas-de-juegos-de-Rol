import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EntityManager } from '@mikro-orm/core';
import { Donacion } from '../entities/Donation.entity';
import { Usuario } from '../entities/User.entity';
import { DonationService } from '../services/donation.service';
import type { ExchangeRateGateway } from '../services/dolarapi.client';
import type { MercadoPagoGateway } from '../services/mercadopago.client';
import { HttpError } from '../security/authorization';

interface MockEm {
  findOne: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  flush: ReturnType<typeof vi.fn>;
  getConnection: ReturnType<typeof vi.fn>;
}

describe('DonationService', () => {
  let executeMock: ReturnType<typeof vi.fn>;
  let mockEm: MockEm;
  let gateway: MercadoPagoGateway;
  let exchangeRates: ExchangeRateGateway;
  let service: DonationService;

  beforeEach(() => {
    executeMock = vi.fn();
    mockEm = {
      findOne: vi.fn(),
      create: vi.fn(),
      flush: vi.fn().mockResolvedValue(undefined),
      getConnection: vi.fn(() => ({ execute: executeMock })),
    };
    gateway = {
      isConfigured: vi.fn(() => false),
      createPreference: vi.fn().mockResolvedValue({
        preferenceId: 'sandbox-pref-10',
        initPoint: 'http://localhost:5173/donations?sandbox=1',
        modoSimulacion: true,
      }),
      getPayment: vi.fn(),
    };
    exchangeRates = {
      getRates: vi.fn().mockResolvedValue({
        fuente: 'dolarapi',
        cotizaciones: [
          {
            casa: 'oficial',
            nombre: 'Dólar Oficial',
            compra: 1000,
            venta: 1000,
            fechaActualizacion: '2026-12-03T00:00:00Z',
          },
          {
            casa: 'blue',
            nombre: 'Dólar Blue',
            compra: 1200,
            venta: 1250,
            fechaActualizacion: '2026-12-03T00:00:00Z',
          },
        ],
      }),
    };
    service = new DonationService(mockEm as unknown as EntityManager, gateway, exchangeRates);
  });

  it('arma el overview con meta de 500 USD, cotización elegida y mensaje rolero aleatorio', async () => {
    mockEm.findOne.mockResolvedValueOnce({ idUsuario: 5, tituloDonador: 'Mecenas' } as Usuario);
    executeMock.mockImplementation(async (sql: string) => {
      if (sql.includes('"totalRecaudado"')) return [{ totalRecaudado: 25000 }];
      if (sql.includes('"totalDonado"')) return [{ cantidadDonaciones: 1, totalDonado: 25000 }];
      return [];
    });

    const overview = await service.getOverview(5, 'blue');

    expect(overview.progresoMeta.cotizacionActiva.casa).toBe('blue');
    expect(overview.progresoMeta.metaUsd).toBe(500);
    expect(overview.progresoMeta.totalRecaudadoUsd).toBe(20);
    expect(overview.progresoMeta.porcentaje).toBe(4);
    expect(overview.progresoMeta.unidadesBaseVampiro).toBe(1);
    expect(overview.progresoMeta.mensajeAleatorio).toContain('Ayudanos a comprar');
  });

  it('crea una donación pendiente y devuelve la preferencia de Mercado Pago', async () => {
    const usuario = { idUsuario: 5, nickname: 'gandalf', tituloDonador: null } as Usuario;
    mockEm.findOne.mockResolvedValueOnce(usuario);
    mockEm.create.mockImplementation((_entity, data: Partial<Donacion>) => ({
      idDonacion: 10,
      ...data,
    }));

    const result = await service.createPreference(
      5,
      { monto: 2500, esAnonima: false, mensaje: '¡Gran herramienta!' },
      'http://localhost:5173',
    );

    expect(result).toEqual({
      idDonacion: 10,
      preferenceId: 'sandbox-pref-10',
      initPoint: 'http://localhost:5173/donations?sandbox=1',
      modoSimulacion: true,
    });
    expect(gateway.createPreference).toHaveBeenCalledWith({
      idDonacion: 10,
      monto: 2500,
      nickname: 'gandalf',
      baseUrl: 'http://localhost:5173',
    });
    expect(mockEm.flush).toHaveBeenCalledTimes(2);
  });

  it('confirma donación en modo sandbox y actualiza el resumen del usuario', async () => {
    const donacion = {
      idDonacion: 10,
      usuario: { idUsuario: 5, nickname: 'gandalf', tituloDonador: null },
      monto: 3500,
      estado: 'pendiente',
    };
    mockEm.findOne
      .mockResolvedValueOnce(donacion)
      .mockResolvedValueOnce({ idUsuario: 5, tituloDonador: null });
    executeMock.mockResolvedValueOnce([{ cantidadDonaciones: 1, totalDonado: 3500 }]);

    const result = await service.confirmDonation(5, 10, {});

    expect(donacion.estado).toBe('aprobada');
    expect(result.estado).toBe('aprobada');
    expect(result.miResumen.tituloMaximo).toBe('Artesano');
    expect(result.miResumen.titulosDisponibles).toEqual(['Plebeyo', 'Mecenas', 'Artesano']);
  });

  it('verifica el pago con la API de Mercado Pago cuando está configurada', async () => {
    vi.mocked(gateway.isConfigured).mockReturnValue(true);
    vi.mocked(gateway.getPayment).mockResolvedValueOnce({
      id: 'mp-pay-999',
      status: 'approved',
      externalReference: '12',
      transactionAmount: 10000,
    });
    const donacion = {
      idDonacion: 12,
      usuario: { idUsuario: 5 },
      monto: 10000,
      estado: 'pendiente',
      mercadoPagoPaymentId: null as string | null,
    };
    mockEm.findOne
      .mockResolvedValueOnce(donacion)
      .mockResolvedValueOnce({ idUsuario: 5, tituloDonador: null });
    executeMock.mockResolvedValueOnce([{ cantidadDonaciones: 1, totalDonado: 10000 }]);

    const result = await service.confirmDonation(5, 12, { paymentId: 'mp-pay-999' });

    expect(gateway.getPayment).toHaveBeenCalledWith('mp-pay-999');
    expect(donacion.estado).toBe('aprobada');
    expect(donacion.mercadoPagoPaymentId).toBe('mp-pay-999');
    expect(result.miResumen.tituloMaximo).toBe('Magnate');
  });

  it('impide confirmar una donación ajena (403)', async () => {
    mockEm.findOne.mockResolvedValueOnce({
      idDonacion: 10,
      usuario: { idUsuario: 99 },
      estado: 'pendiente',
    });

    await expect(service.confirmDonation(5, 10, {})).rejects.toThrow(HttpError);
  });

  it('devuelve el leaderboard por cantidad (COUNT) y por monto total (SUM)', async () => {
    executeMock
      .mockResolvedValueOnce([
        {
          idUsuario: 2,
          nickname: 'dm_frecuente',
          nombreUsuario: 'DM',
          tituloDonador: 'Mecenas',
          esAnfitrion: true,
          esJugador: false,
          cantidadDonaciones: 5,
          montoTotal: 2500,
        },
      ])
      .mockResolvedValueOnce([
        {
          idUsuario: 3,
          nickname: 'gran_magnate',
          nombreUsuario: 'Magnate',
          tituloDonador: 'Magnate',
          esAnfitrion: false,
          esJugador: true,
          cantidadDonaciones: 1,
          montoTotal: 15000,
        },
      ]);

    const leaderboard = await service.getLeaderboard();

    expect(leaderboard.porCantidad).toHaveLength(1);
    expect(leaderboard.porCantidad[0].nickname).toBe('dm_frecuente');
    expect(leaderboard.porCantidad[0].cantidadDonaciones).toBe(5);
    expect(leaderboard.porCantidad[0].esAnfitrion).toBe(true);

    expect(leaderboard.porMonto).toHaveLength(1);
    expect(leaderboard.porMonto[0].nickname).toBe('gran_magnate');
    expect(leaderboard.porMonto[0].montoTotal).toBe(15000);
    expect(leaderboard.porMonto[0].esJugador).toBe(true);
  });

  it('rechaza elegir título si el usuario nunca donó (precondición)', async () => {
    const usuario = { idUsuario: 7, tituloDonador: null } as Usuario;
    mockEm.findOne.mockResolvedValueOnce(usuario).mockResolvedValueOnce(usuario);
    executeMock.mockResolvedValueOnce([{ cantidadDonaciones: 0, totalDonado: 0 }]);

    await expect(service.selectTitle(7, { titulo: 'Plebeyo' })).rejects.toThrow(
      /al menos una donación aprobada/,
    );
  });

  it('rechaza elegir un título superior al monto donado', async () => {
    const usuario = { idUsuario: 7, tituloDonador: null } as Usuario;
    mockEm.findOne.mockResolvedValueOnce(usuario).mockResolvedValueOnce(usuario);
    executeMock.mockResolvedValueOnce([{ cantidadDonaciones: 1, totalDonado: 800 }]);

    await expect(service.selectTitle(7, { titulo: 'Magnate' })).rejects.toThrow(
      /Todavía no desbloqueaste/,
    );
  });

  it('permite elegir cualquier título desbloqueado o quitarlo', async () => {
    const usuario = { idUsuario: 7, tituloDonador: null as string | null } as Usuario;
    mockEm.findOne.mockResolvedValueOnce(usuario).mockResolvedValueOnce(usuario);
    executeMock.mockResolvedValueOnce([{ cantidadDonaciones: 2, totalDonado: 4500 }]);

    const updated = await service.selectTitle(7, { titulo: 'Mecenas' });
    expect(usuario.tituloDonador).toBe('Mecenas');
    expect(updated.tituloActual).toBe('Mecenas');

    mockEm.findOne.mockResolvedValueOnce(usuario).mockResolvedValueOnce(usuario);
    executeMock.mockResolvedValueOnce([{ cantidadDonaciones: 2, totalDonado: 4500 }]);

    const cleared = await service.selectTitle(7, { titulo: null });
    expect(usuario.tituloDonador).toBeNull();
    expect(cleared.tituloActual).toBeNull();
  });
});
