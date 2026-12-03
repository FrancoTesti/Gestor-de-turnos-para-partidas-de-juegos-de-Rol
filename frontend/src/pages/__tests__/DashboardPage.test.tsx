import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DashboardPage } from '../DashboardPage';

// Generar 25 usuarios para probar la paginación de 20 por página
const mockUsuarios = Array.from({ length: 25 }, (_, i) => ({
  idUsuario: i + 1,
  nickname: `usuario_${i + 1}`,
  nombreUsuario: `Nombre ${i + 1}`,
  imagen: '',
}));

const mocks = vi.hoisted(() => ({ api: vi.fn() }));

// El contexto solo aporta la sesión; el directorio lo pide la página a la API.
vi.mock('../../context/UserContext', () => ({
  useUser: () => ({
    usuarioLogueado: { idUsuario: 21, nickname: 'Messi18122022' },
    esJugador: true,
    esAnfitrion: false,
    cargandoSesion: false,
  }),
}));
vi.mock('../../services/api', () => ({ api: mocks.api }));

const respuestas: Record<string, unknown> = {
  '/usuarios': mockUsuarios,
  '/jugadores': [{ idUsuario: 21, estado: true }],
  '/anfitriones': [{ idUsuario: 2, karma: 0, cantPartidasActuales: 0 }],
};

beforeEach(() => {
  mocks.api.mockReset();
  mocks.api.mockImplementation(async (path: string) => respuestas[path]);
});

describe('DashboardPage', () => {
  it('muestra la identidad con ID de usuario y rol actual', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Messi18122022')).toBeInTheDocument();
    expect(screen.getByText(/#21/)).toBeInTheDocument();
    expect(screen.getByText('Rol actual:')).toBeInTheDocument();
    expect(screen.getAllByText(/jugador/i).length).toBeGreaterThan(0);
  });

  it('carga el directorio por demanda y muestra totales y el rol de los demás usuarios', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    const fila = (await screen.findByText('usuario_2')).closest('li')!;
    expect(fila).toHaveTextContent('anfitrion');
    expect(screen.getByText('usuario_1').closest('li')).toHaveTextContent('usuario');
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(mocks.api.mock.calls.map((c) => c[0]).sort()).toEqual([
      '/anfitriones',
      '/jugadores',
      '/usuarios',
    ]);
  });

  it('muestra el error y permite reintentar si falla la carga del directorio', async () => {
    mocks.api.mockRejectedValueOnce(new Error('Sin conexión'));
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('usuario_1')).toBeInTheDocument();
  });

  it('pagina el directorio de usuarios a un máximo de 20 por página', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    // Debe mostrar los primeros 20 usuarios en la página 1
    expect(await screen.findByText('usuario_1')).toBeInTheDocument();
    expect(screen.getByText('usuario_20')).toBeInTheDocument();
    // El usuario 21 y 25 NO deben estar en la página 1
    expect(screen.queryByText('usuario_21')).not.toBeInTheDocument();
    expect(screen.queryByText('usuario_25')).not.toBeInTheDocument();

    // Controles de paginación
    expect(screen.getByText(/Pág\. 1 de 2/)).toBeInTheDocument();
    const btnSiguiente = screen.getByRole('button', { name: /Siguiente/i });
    expect(btnSiguiente).not.toBeDisabled();

    // Avanzar a la página 2
    fireEvent.click(btnSiguiente);
    expect(screen.getByText(/Pág\. 2 de 2/)).toBeInTheDocument();
    expect(screen.getByText('usuario_21')).toBeInTheDocument();
    expect(screen.getByText('usuario_25')).toBeInTheDocument();
    expect(screen.queryByText('usuario_1')).not.toBeInTheDocument();

    // Volver a la página 1
    const btnAnterior = screen.getByRole('button', { name: /Anterior/i });
    fireEvent.click(btnAnterior);
    expect(screen.getByText(/Pág\. 1 de 2/)).toBeInTheDocument();
    expect(screen.getByText('usuario_1')).toBeInTheDocument();
  });
});
