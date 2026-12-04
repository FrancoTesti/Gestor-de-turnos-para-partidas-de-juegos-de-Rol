import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, beforeEach, describe, it, expect } from 'vitest';
import { UsersPage } from '../UsersPage';
const mocks = vi.hoisted(() => ({ reload: vi.fn(), logout: vi.fn(), api: vi.fn() }));
const usuarios = [
  { idUsuario: 1, nickname: 'admin', nombreUsuario: 'Administrador', imagen: '' },
  { idUsuario: 2, nickname: 'pepito', nombreUsuario: 'Pepe', imagen: '' },
];
vi.mock('../../context/UserContext', () => ({
  useUser: () => ({
    usuarioLogueado: { idUsuario: 1, nickname: 'admin' },
    esAnfitrion: true,
    esJugador: false,
    refrescarSesion: mocks.reload,
    logout: mocks.logout,
  }),
}));
vi.mock('../../services/api', () => ({ api: mocks.api }));
// El listado ya no viene del contexto: la página lo pide a GET /usuarios.
const listados = () =>
  mocks.api.mock.calls.filter((c) => c[0] === '/usuarios' && c.length === 1).length;
const respuestaApi = async (path: string, method?: string) =>
  path === '/usuarios' && !method ? usuarios : {};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.api.mockImplementation(respuestaApi);
  mocks.reload.mockResolvedValue(undefined);
});
const renderCargada = async () => {
  render(<UsersPage />);
  await screen.findByText(/Listado de usuarios \(2\)/i);
};
describe('Usuarios conectados a la API', () => {
  it('pide el listado al montar, lo muestra y abre detalle', async () => {
    await renderCargada();
    expect(mocks.api).toHaveBeenCalledWith('/usuarios');
    fireEvent.click(screen.getByText('admin'));
    expect(screen.getByRole('button', { name: /Editar/i })).toBeInTheDocument();
  });
  it('no permite editar o borrar una cuenta ajena', async () => {
    await renderCargada();
    fireEvent.click(screen.getByText('pepito'));
    expect(screen.queryByRole('button', { name: /Editar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Eliminar/i })).not.toBeInTheDocument();
  });
  it('crea en el servidor y recarga el listado', async () => {
    await renderCargada();
    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    fireEvent.change(screen.getByLabelText(/Nombre de usuario/), {
      target: { value: 'Nuevo usuario' },
    });
    fireEvent.change(screen.getByLabelText(/Nickname/), { target: { value: 'nuevo' } });
    fireEvent.change(screen.getByLabelText(/Contraseña/), { target: { value: 'pass123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(mocks.api).toHaveBeenCalledWith('/usuarios', 'POST', {
        nombreUsuario: 'Nuevo usuario',
        nickname: 'nuevo',
        contrasena: 'pass123',
        imagen: '',
      }),
    );
    await waitFor(() => expect(listados()).toBe(2));
  });
  it('muestra el error y permite reintentar cuando falla la carga del listado', async () => {
    mocks.api.mockRejectedValueOnce(new Error('Sin conexión'));
    render(<UsersPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(/Listado de usuarios \(2\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('actualiza sin mandar id ni contraseña vacía', async () => {
    await renderCargada();
    fireEvent.click(screen.getByText('admin'));
    fireEvent.click(screen.getByRole('button', { name: /Editar/i }));
    fireEvent.change(screen.getByLabelText(/Nickname/), { target: { value: 'editado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() =>
      expect(mocks.api).toHaveBeenCalledWith('/usuarios/1', 'PUT', {
        nombreUsuario: 'Administrador',
        nickname: 'editado',
        imagen: '',
      }),
    );
    // La cuenta editada es la propia: se refresca la sesión y el listado.
    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    await waitFor(() => expect(listados()).toBe(2));
  });
  it('mantiene formulario y muestra error cuando falla el guardado', async () => {
    await renderCargada();
    mocks.api.mockRejectedValue(new Error('El nickname ya está en uso'));
    fireEvent.click(screen.getByText('admin'));
    fireEvent.click(screen.getByRole('button', { name: /Editar/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('El nickname ya está en uso');
    expect(mocks.reload).not.toHaveBeenCalled();
  });
  it('elimina realmente la cuenta y cierra sesión', async () => {
    await renderCargada();
    fireEvent.click(screen.getByText('admin'));
    fireEvent.click(screen.getByRole('button', { name: /Eliminar/i }));
    // La confirmación es un modal de React: no se borra hasta confirmar.
    expect(mocks.api).not.toHaveBeenCalledWith('/usuarios/1', 'DELETE');
    expect(screen.getByText(/¿Eliminar tu cuenta\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }));
    await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('/usuarios/1', 'DELETE'));
    await waitFor(() => expect(mocks.logout).toHaveBeenCalled());
  });

  it('ordena los usuarios por rol (Anfitrión -> Jugador -> Usuario) y luego por ID, y permite filtrar por rol', async () => {
    const desordenados = [
      { idUsuario: 5, nickname: 'usu_5', nombreUsuario: 'Usuario 5', imagen: '' },
      { idUsuario: 4, nickname: 'jug_4', nombreUsuario: 'Jugador 4', imagen: '' },
      { idUsuario: 3, nickname: 'anf_3', nombreUsuario: 'Anfitrion 3', imagen: '' },
      { idUsuario: 1, nickname: 'anf_1', nombreUsuario: 'Anfitrion 1', imagen: '' },
      { idUsuario: 2, nickname: 'usu_2', nombreUsuario: 'Usuario 2', imagen: '' },
    ];
    mocks.api.mockImplementation(async (path: string, method?: string) => {
      if (method) return {};
      if (path === '/usuarios') return desordenados;
      if (path === '/anfitriones') return [{ idUsuario: 3 }, { idUsuario: 1 }];
      if (path === '/jugadores') return [{ idUsuario: 4 }];
      return [];
    });

    render(<UsersPage />);
    await screen.findByText(/Listado de usuarios \(5\)/i);

    const titulos = screen.getAllByRole('heading', { level: 3 }).map((node) => node.textContent);
    expect(titulos).toEqual(['anf_1', 'anf_3', 'jug_4', 'usu_2', 'usu_5']);

    fireEvent.click(screen.getByRole('button', { name: 'Jugadores' }));
    expect(screen.getAllByRole('heading', { level: 3 }).map((node) => node.textContent)).toEqual([
      'jug_4',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Anfitriones' }));
    expect(screen.getAllByRole('heading', { level: 3 }).map((node) => node.textContent)).toEqual([
      'anf_1',
      'anf_3',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Usuarios' }));
    expect(screen.getAllByRole('heading', { level: 3 }).map((node) => node.textContent)).toEqual([
      'usu_2',
      'usu_5',
    ]);
  });
});
