import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClassesPage } from '../ClassesPage';
import { ShopsPage } from '../ShopsPage';
import { CharactersPage } from '../CharactersPage';
import { CharacterFormPage } from '../CharacterFormPage';

const mocks = vi.hoisted(() => ({ api: vi.fn(), jugadores: [{ idUsuario: 1, estado: true }] }));
vi.mock('../../services/api', () => ({ api: mocks.api }));
vi.mock('../../context/UserContext', () => ({
  useUser: () => ({
    usuarioLogueado: { idUsuario: 1 },
    esJugador: mocks.jugadores.length > 0,
    esAnfitrion: true,
    rolDe: () => 'anfitrion',
  }),
}));
beforeEach(() => {
  mocks.api.mockReset();
  mocks.api.mockResolvedValue([]);
  mocks.jugadores = [{ idUsuario: 1, estado: true }];
});
afterEach(cleanup);

it.each([ClassesPage, ShopsPage, CharactersPage])(
  'recupera la carga de %s después de un fallo de red',
  async (Page) => {
    let failed = true;
    mocks.api.mockImplementation(async () => {
      if (failed) throw new Error('Sin conexión');
      return [];
    });
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    failed = false;
    const previousCalls = mocks.api.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(mocks.api.mock.calls.length).toBeGreaterThan(previousCalls));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  },
);

it('permite crear un personaje a una cuenta con ambos perfiles', async () => {
  render(
    <MemoryRouter initialEntries={['/characters']}>
      <Routes>
        <Route path="/characters" element={<CharactersPage />} />
        <Route path="/characters/new" element={<CharacterFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: /Crear Personaje/ }));
  expect(await screen.findByRole('heading', { name: 'Crear Nuevo Personaje' })).toBeInTheDocument();
  await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('/personajes'));
});

it('no ofrece crear personajes a una cuenta que solo es anfitriona', async () => {
  mocks.jugadores = [];
  render(
    <MemoryRouter initialEntries={['/characters']}>
      <CharactersPage />
    </MemoryRouter>,
  );
  await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('/personajes'));
  expect(screen.queryByRole('button', { name: /Crear Personaje/ })).not.toBeInTheDocument();
});
