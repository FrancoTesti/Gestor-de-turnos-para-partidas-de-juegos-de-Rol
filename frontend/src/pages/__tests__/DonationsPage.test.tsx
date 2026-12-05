import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DonationsPage } from '../DonationsPage';
import type { DonationsOverview, LeaderboardResponse } from '../../interfaces';

const mocks = vi.hoisted(() => ({
  getDonationsOverview: vi.fn(),
  getDonationsLeaderboard: vi.fn(),
  createDonationPreference: vi.fn(),
  confirmDonation: vi.fn(),
  selectDonationTitle: vi.fn(),
  refrescarSesion: vi.fn(),
  usuarioLogueado: {
    idUsuario: 1,
    nombreUsuario: 'Franco',
    nickname: 'franco_dm',
    imagen: '',
    tituloDonador: null as string | null,
  },
}));

vi.mock('../../context/UserContext', () => ({
  useUser: () => ({
    usuarioLogueado: mocks.usuarioLogueado,
    esJugador: true,
    esAnfitrion: true,
    refrescarSesion: mocks.refrescarSesion,
  }),
}));

vi.mock('../../services/donation.service', () => ({
  getDonationsOverview: mocks.getDonationsOverview,
  getDonationsLeaderboard: mocks.getDonationsLeaderboard,
  createDonationPreference: mocks.createDonationPreference,
  confirmDonation: mocks.confirmDonation,
  selectDonationTitle: mocks.selectDonationTitle,
}));

const overviewBase: DonationsOverview = {
  donadores: [
    {
      idDonacion: 101,
      idUsuario: 2,
      nickname: 'el_mecenas',
      nombreUsuario: 'Marcos',
      imagen: '',
      esAnfitrion: true,
      esJugador: false,
      tituloDonador: 'Mecenas',
      monto: 2500,
      mensaje: '¡Excelente app para nuestras mesas!',
      estado: 'aprobada',
      fecha: '2026-11-20T15:00:00.000Z',
    },
  ],
  miResumen: {
    totalDonado: 3500,
    cantidadDonaciones: 2,
    tituloMaximo: 'Artesano',
    titulosDisponibles: ['Plebeyo', 'Mecenas', 'Artesano'],
    tituloActual: null,
  },
  mercadoPagoConfigurado: false,
  progresoMeta: {
    metaUsd: 500,
    metaArs: 500000,
    unidadBaseUsd: 20,
    totalRecaudadoArs: 250000,
    totalRecaudadoUsd: 250,
    porcentaje: 50,
    metaAlcanzada: false,
    unidadesBaseVampiro: 12.5,
    desgloseUnidades: [
      {
        id: 'vampiro',
        clase: 'Vampiros',
        valorUsd: 20,
        cantidad: 12,
        etiqueta: '12 espejos para los vampiros',
      },
      {
        id: 'barbaro',
        clase: 'Bárbaros',
        valorUsd: 10,
        cantidad: 1,
        etiqueta: '1 espada para el bárbaro',
      },
    ],
    mensajeAleatorio:
      'Ayudanos a comprar 25 espejos para los vampiros (ya llevamos 12.5 y faltan 12.5).',
    presetsRoleros: [
      {
        id: 'duende',
        clase: 'Duendes',
        valorUsd: 1,
        valorArsEstimado: 1000,
        objeto: 'Una monedita de oro para el duende',
      },
      {
        id: 'elfo',
        clase: 'Elfos',
        valorUsd: 2,
        valorArsEstimado: 2000,
        objeto: 'Una varita mágica para el elfo',
      },
      {
        id: 'vikingo',
        clase: 'Vikingos',
        valorUsd: 5,
        valorArsEstimado: 5000,
        objeto: 'Un escudo para los vikingos',
      },
      {
        id: 'barbaro',
        clase: 'Bárbaros',
        valorUsd: 10,
        valorArsEstimado: 10000,
        objeto: 'Una espada para el bárbaro',
      },
      {
        id: 'vampiro',
        clase: 'Vampiros',
        valorUsd: 20,
        valorArsEstimado: 20000,
        objeto: 'Un espejo para el vampiro',
      },
    ],
    cotizacionActiva: {
      casa: 'oficial',
      nombre: 'Dólar Oficial',
      compra: 980,
      venta: 1000,
      fechaActualizacion: '2026-12-03T00:00:00Z',
    },
    cotizacionesDisponibles: [
      {
        casa: 'oficial',
        nombre: 'Dólar Oficial',
        compra: 980,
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
    fuenteCotizacion: 'dolarapi',
  },
};

const leaderboardMock: LeaderboardResponse = {
  porCantidad: [
    {
      idUsuario: 1,
      nickname: 'franco_dm',
      nombreUsuario: 'Franco',
      esAnfitrion: true,
      esJugador: true,
      tituloDonador: 'Artesano',
      cantidadDonaciones: 4,
      montoTotal: 3500,
    },
  ],
  porMonto: [
    {
      idUsuario: 9,
      nickname: 'lord_magnate',
      nombreUsuario: 'Sofía',
      esAnfitrion: false,
      esJugador: true,
      tituloDonador: 'Magnate',
      cantidadDonaciones: 1,
      montoTotal: 15000,
    },
  ],
};

describe('DonationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.usuarioLogueado.tituloDonador = null;
    mocks.getDonationsOverview.mockResolvedValue(overviewBase);
    mocks.getDonationsLeaderboard.mockResolvedValue(leaderboardMock);
    mocks.refrescarSesion.mockResolvedValue(undefined);
  });

  it('muestra el título Donaciones, el manifiesto indie exacto y el muro de donadores no anónimos', async () => {
    render(
      <MemoryRouter>
        <DonationsPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Donaciones' })).toBeInTheDocument();
    expect(
      screen.getByText(/Somos una organización de desarrollo indie, que detectó una necesidad/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Dungeon and Dragons & Path Finder/)).toBeInTheDocument();

    expect(await screen.findByText('@el_mecenas')).toBeInTheDocument();
    expect(screen.getByText(/¡Excelente app para nuestras mesas!/)).toBeInTheDocument();
  });

  it('valida el formulario de donación por campo con Zod', async () => {
    render(
      <MemoryRouter>
        <DonationsPage />
      </MemoryRouter>,
    );

    const inputMonto = await screen.findByLabelText(/Monto en ARS/i);
    fireEvent.change(inputMonto, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Donar con Mercado Pago' }));

    expect(await screen.findByText('El monto debe ser un número mayor a 0.')).toBeInTheDocument();
    expect(mocks.createDonationPreference).not.toHaveBeenCalled();
  });

  it('permite iniciar una donación con Mercado Pago y confirmar en modo sandbox', async () => {
    mocks.createDonationPreference.mockResolvedValueOnce({
      idDonacion: 55,
      preferenceId: 'sandbox-pref-55',
      initPoint: 'http://localhost:5173/donations?sandbox=1',
      modoSimulacion: true,
    });
    mocks.confirmDonation.mockResolvedValueOnce({
      idDonacion: 55,
      estado: 'aprobada',
      miResumen: overviewBase.miResumen,
    });

    render(
      <MemoryRouter>
        <DonationsPage />
      </MemoryRouter>,
    );

    await screen.findByText('@el_mecenas');

    fireEvent.click(screen.getByRole('button', { name: 'Donar con Mercado Pago' }));

    await waitFor(() =>
      expect(mocks.createDonationPreference).toHaveBeenCalledWith({
        monto: 1500,
        esAnonima: false,
        mensaje: undefined,
      }),
    );

    const btnSandbox = await screen.findByRole('button', {
      name: /Confirmar pago de prueba/i,
    });
    fireEvent.click(btnSandbox);

    await waitFor(() => expect(mocks.confirmDonation).toHaveBeenCalledWith(55));
    await waitFor(() => expect(mocks.refrescarSesion).toHaveBeenCalled());
  });

  it('abre el modal de Leaderboard y alterna entre ranking por cantidad y por monto total', async () => {
    render(
      <MemoryRouter>
        <DonationsPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Ver Leaderboard/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('franco_dm')).toBeInTheDocument();
    expect(screen.getByText('4 donaciones')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Por monto total donado/i }));
    expect(await screen.findByText('lord_magnate')).toBeInTheDocument();
    expect(screen.getByText(/15\.000/)).toBeInTheDocument();
  });

  it('permite elegir cualquiera de los títulos desbloqueados', async () => {
    mocks.selectDonationTitle.mockResolvedValueOnce({
      ...overviewBase.miResumen,
      tituloActual: 'Artesano',
    });

    render(
      <MemoryRouter>
        <DonationsPage />
      </MemoryRouter>,
    );

    const botonesElegir = await screen.findAllByRole('button', { name: 'Elegir título' });
    // Plebeyo, Mecenas y Artesano están desbloqueados (3 botones)
    expect(botonesElegir).toHaveLength(3);
    expect(screen.getAllByText('Bloqueado')).toHaveLength(2);

    fireEvent.click(botonesElegir[2]);

    await waitFor(() => expect(mocks.selectDonationTitle).toHaveBeenCalledWith('Artesano'));
    await waitFor(() => expect(mocks.refrescarSesion).toHaveBeenCalled());
  });

  it('muestra la barra de meta de US$ 500, permite cambiar la moneda en el dropdown y elegir una clase rolera', async () => {
    render(
      <MemoryRouter>
        <DonationsPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/Ayudanos a comprar 25 espejos para los vampiros/),
    ).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '50');
    expect(screen.getByText(/Valuación Dólar Oficial/)).toBeInTheDocument();

    // Cambiar dropdown a ARS (Dólar Blue) dispara consulta al backend con casa='blue'
    const selectMoneda = screen.getByLabelText(/Ver valores en/i);
    fireEvent.change(selectMoneda, { target: { value: 'ars:blue' } });
    await waitFor(() => expect(mocks.getDonationsOverview).toHaveBeenCalledWith('blue'));

    // Seleccionar Vampiros (US$ 20 -> $20.000 ARS) completa el monto del formulario
    fireEvent.click(screen.getByRole('button', { name: /Vampiros/i }));
    expect(screen.getByLabelText(/Monto en ARS/i)).toHaveValue(20000);
  });
});
