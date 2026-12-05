import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProfilesPage } from '../ProfilesPage';

const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  reload: vi.fn(),
  logout: vi.fn(),
  state: {
    usuarioLogueado: { idUsuario: 1, nombreUsuario: 'Renzo', nickname: 'renzo', imagen: '' },
    esJugador: true,
    esAnfitrion: false,
  },
  // Lo que devuelve la API para los perfiles propios (GET /jugadores/1 y /anfitriones/1).
  jugador: { idUsuario: 1, estado: true } as Record<string, unknown>,
  anfitrion: { idUsuario: 1, karma: 1, cantPartidasActuales: 1 } as Record<string, unknown>,
}));
const respuestaApi = async (path: string, method?: string) => {
  if (method) return undefined;
  if (path === '/jugadores/1') return mocks.jugador;
  if (path === '/anfitriones/1') return mocks.anfitrion;
  return undefined;
};

vi.mock('../../context/UserContext', () => ({
  useUser: () => ({ ...mocks.state, refrescarSesion: mocks.reload, logout: mocks.logout }),
}));
vi.mock('../../services/api', () => ({ api: mocks.api }));

describe('ProfilesPage', () => {
  beforeEach(() => {
    mocks.api.mockReset();
    mocks.reload.mockReset();
    mocks.logout.mockReset();
    mocks.api.mockImplementation(respuestaApi);
    mocks.reload.mockResolvedValue(undefined);
    mocks.logout.mockResolvedValue(undefined);
    mocks.state.esJugador = true;
    mocks.state.esAnfitrion = false;
    mocks.jugador = { idUsuario: 1, estado: true };
  });

  it('muestra los datos de la cuenta propia y pide solo el perfil que la sesión tiene', async () => {
    render(<ProfilesPage />);

    expect(screen.getByText('Renzo')).toBeInTheDocument();
    expect(screen.getByText('@renzo')).toBeInTheDocument();
    expect(await screen.findByText('Estado: Activo')).toBeInTheDocument();
    expect(screen.getByText('Todavía no tenés perfil de anfitrión.')).toBeInTheDocument();
    expect(mocks.api.mock.calls).toEqual([['/jugadores/1']]);
  });

  it('actualiza el perfil de jugador y permite crear el perfil de anfitrión propio', async () => {
    render(<ProfilesPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar estado' }));
    mocks.jugador = { idUsuario: 1, estado: false };
    await waitFor(() =>
      expect(mocks.api).toHaveBeenCalledWith('/jugadores/1', 'PUT', { estado: false }),
    );
    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    expect(await screen.findByText(/marcado como inactivo/)).toBeInTheDocument();
    // Tras el cambio se vuelve a pedir el perfil propio.
    expect(await screen.findByText('Estado: Inactivo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Crear perfil de anfitrión' }));
    await waitFor(() =>
      expect(mocks.api).toHaveBeenCalledWith('/anfitriones', 'POST', { idUsuario: 1 }),
    );
  });

  it('muestra el karma y las partidas calculadas por el servidor', async () => {
    mocks.state.esAnfitrion = true;
    render(<ProfilesPage />);

    expect(await screen.findByText('Karma: 1. Partidas activas: 1')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Crear perfil de anfitrión' }),
    ).not.toBeInTheDocument();
  });

  it('muestra el error del servidor cuando un perfil tiene datos relacionados', async () => {
    render(<ProfilesPage />);
    const eliminar = await screen.findByRole('button', { name: 'Eliminar perfil de jugador' });
    mocks.api.mockRejectedValueOnce(
      new Error(
        'El registro tiene datos relacionados. Resolvé esas relaciones antes de eliminarlo.',
      ),
    );

    fireEvent.click(eliminar);
    // La baja se confirma en el modal de React.
    expect(mocks.api).not.toHaveBeenCalledWith('/jugadores/1', 'DELETE');
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('datos relacionados');
    expect(mocks.reload).not.toHaveBeenCalled();
  });

  it('edita los datos propios sin enviar el identificador', async () => {
    render(<ProfilesPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Editar mis datos' }));
    fireEvent.change(screen.getByLabelText(/Nickname/), { target: { value: 'renzo2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() =>
      expect(mocks.api).toHaveBeenCalledWith('/usuarios/1', 'PUT', {
        nombreUsuario: 'Renzo',
        nickname: 'renzo2',
        imagen: '',
      }),
    );
    expect(mocks.logout).not.toHaveBeenCalled();
  });

  it('cierra la sesión cuando se cambia la contraseña', async () => {
    render(<ProfilesPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Editar mis datos' }));
    fireEvent.change(screen.getByLabelText(/Contraseña/), { target: { value: 'nuevaclave' } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() =>
      expect(mocks.api).toHaveBeenCalledWith('/usuarios/1', 'PUT', {
        nombreUsuario: 'Renzo',
        nickname: 'renzo',
        imagen: '',
        contrasena: 'nuevaclave',
      }),
    );
    await waitFor(() => expect(mocks.logout).toHaveBeenCalled());
  });

  it('muestra el error y permite reintentar si falla la carga del perfil propio', async () => {
    mocks.api.mockRejectedValueOnce(new Error('Sin conexión'));
    render(<ProfilesPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Estado: Activo')).toBeInTheDocument();
  });

  it('informa cuando la cuenta no tiene perfil de jugador', () => {
    mocks.state.esJugador = false;
    render(<ProfilesPage />);

    expect(screen.getByText('Todavía no tenés perfil de jugador.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear perfil de jugador' })).toBeInTheDocument();
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it('muestra la cabecera de Configuración y permite seleccionar el color de acento', () => {
    render(<ProfilesPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Configuración' })).toBeInTheDocument();
    expect(screen.getByText(/Color de Botones y Acentos/i)).toBeInTheDocument();

    const btnAmbar = screen.getByText(/Ámbar Forja/i);
    expect(btnAmbar).toBeInTheDocument();
    fireEvent.click(btnAmbar);
  });
});
