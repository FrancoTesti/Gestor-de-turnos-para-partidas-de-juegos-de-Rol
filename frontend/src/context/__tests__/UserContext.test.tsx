import { act, render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { UserProvider, useUser } from '../UserContext';
import { api } from '../../services/api';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const user = { idUsuario: 1, nickname: 'renzo', nombreUsuario: 'Renzo', imagen: '' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function Account() {
  const {
    usuarioLogueado,
    esJugador,
    esAnfitrion,
    rolDe,
    loguearse,
    refrescarSesion,
    cargandoSesion,
  } = useUser();
  if (cargandoSesion) return <p>Cargando</p>;
  return (
    <>
      <p>
        {usuarioLogueado?.nickname ?? 'Sin sesión'} / jugador:{String(esJugador)} anfitrion:
        {String(esAnfitrion)} / {rolDe(usuarioLogueado?.idUsuario ?? 0)}
      </p>
      <button onClick={() => void loguearse('renzo', 'clave')}>Entrar</button>
      <button onClick={() => void refrescarSesion()}>Refrescar</button>
    </>
  );
}

it('al iniciar solo pide /auth/me: no carga listados de usuarios, jugadores ni anfitriones', async () => {
  const fetchMock = vi.fn(async () =>
    json({ usuario: user, roles: { idUsuario: 1, jugador: true, anfitrion: false } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  render(
    <UserProvider>
      <Account />
    </UserProvider>,
  );
  await waitFor(() =>
    expect(screen.getByText('renzo / jugador:true anfitrion:false / jugador')).toBeInTheDocument(),
  );
  expect(fetchMock.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['/api/auth/me']);
});

it('tras el login los roles salen de la respuesta y el token no se guarda en localStorage', async () => {
  const fetchMock = vi.fn(async (path: string) => {
    if (path === '/api/auth/me') return json({ message: 'No autorizado' }, 401);
    return json({
      token: 'secreto',
      usuario: user,
      roles: { idUsuario: 1, jugador: true, anfitrion: true },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  const storage = { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() };
  vi.stubGlobal('localStorage', storage);
  render(
    <UserProvider>
      <Account />
    </UserProvider>,
  );
  await waitFor(() => expect(screen.getByText(/Sin sesión/)).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  await waitFor(() =>
    expect(screen.getByText('renzo / jugador:true anfitrion:true / anfitrion')).toBeInTheDocument(),
  );
  expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/auth/me', '/api/auth/login']);
  expect(storage.setItem).not.toHaveBeenCalled();
});

it('refrescarSesion actualiza el usuario y los roles desde /auth/me', async () => {
  let roles = { idUsuario: 1, jugador: true, anfitrion: false };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => json({ usuario: user, roles })),
  );
  render(
    <UserProvider>
      <Account />
    </UserProvider>,
  );
  await waitFor(() => expect(screen.getByText(/anfitrion:false/)).toBeInTheDocument());
  roles = { idUsuario: 1, jugador: true, anfitrion: true };
  fireEvent.click(screen.getByRole('button', { name: 'Refrescar' }));
  await waitFor(() =>
    expect(screen.getByText('renzo / jugador:true anfitrion:true / anfitrion')).toBeInTheDocument(),
  );
});

it('un rechazo real de la API limpia la identidad y los roles del contexto', async () => {
  let expired = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      if (expired) return json({ message: 'Sesión expirada' }, 401);
      return json({ usuario: user, roles: { idUsuario: 1, jugador: true, anfitrion: true } });
    }),
  );
  render(
    <UserProvider>
      <Account />
    </UserProvider>,
  );
  await waitFor(() => expect(screen.getByText(/^renzo/)).toBeInTheDocument());
  expired = true;
  await act(async () => {
    await expect(api('/sesiones')).rejects.toMatchObject({ status: 401 });
  });
  expect(
    screen.getByText('Sin sesión / jugador:false anfitrion:false / usuario'),
  ).toBeInTheDocument();
});
