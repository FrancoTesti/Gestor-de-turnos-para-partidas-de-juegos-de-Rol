import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, beforeEach, describe, it, expect } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CharactersPage } from '../CharactersPage';
import { CharacterFormPage } from '../CharacterFormPage';
import type { Personaje, Clase } from '../../interfaces';

const mocks = vi.hoisted(() => {
  const mockPersonajes: Personaje[] = [
    {
      idPersonaje: 1,
      nombreFicticio: 'Thorin',
      raza: 'Enano',
      nivel: 2,
      xp: 150,
      dinero: 250,
      idClase: 1,
      claseNombre: 'Guerrero',
      idUsuarioJugador: 10,
      jugadorNombre: 'jugador10',
      idPartida: 1,
      partidaNombre: 'Mina Perdida',
    } as Personaje,
    {
      idPersonaje: 2,
      nombreFicticio: 'Gandalf',
      raza: 'Humano',
      nivel: 5,
      xp: 900,
      dinero: 500,
      idClase: 2,
      claseNombre: 'Mago',
      idUsuarioJugador: 10,
      jugadorNombre: 'jugador10',
      idPartida: 2,
      partidaNombre: 'Torre Arcana',
    } as Personaje,
  ];

  const mockClases: Clase[] = [
    { idClase: 1, nombreClase: 'Guerrero', descripcionClase: 'Fuerza y combate' },
    { idClase: 2, nombreClase: 'Mago', descripcionClase: 'Magia arcana' },
  ];

  const mockPartidas = [
    {
      idPartida: 1,
      nombre: 'Mina Perdida',
      estado: 'activa',
      limiteJugadores: 4,
      esPrivada: false,
    },
    { idPartida: 2, nombre: 'Torre Arcana', estado: 'activa', limiteJugadores: 2, esPrivada: true },
  ];

  return { mockPersonajes, mockClases, mockPartidas };
});

vi.mock('../../context/UserContext', () => ({
  useUser: () => ({
    usuarioLogueado: { idUsuario: 10, nickname: 'jugador10' },
    esJugador: true,
    esAnfitrion: false,
  }),
}));

vi.mock('../../services/api', () => ({
  api: vi.fn().mockImplementation((url: string) => {
    if (url === '/partidas') return Promise.resolve(mocks.mockPartidas);
    return Promise.resolve([]);
  }),
}));

vi.mock('../../services/class.service', () => ({
  getClasses: vi.fn().mockImplementation(() => Promise.resolve(mocks.mockClases)),
}));

vi.mock('../../services/character.service', () => ({
  getCharacters: vi.fn().mockImplementation(() => Promise.resolve(mocks.mockPersonajes)),
  getCharacterById: vi.fn().mockImplementation((id: number) => {
    const found = mocks.mockPersonajes.find((p) => p.idPersonaje === id);
    return found ? Promise.resolve(found) : Promise.reject(new Error('Personaje no encontrado'));
  }),
  createCharacter: vi
    .fn()
    .mockImplementation((data) =>
      Promise.resolve({ idPersonaje: 3, ...data, nivel: 1, xp: 0, dinero: 100 }),
    ),
  updateCharacter: vi
    .fn()
    .mockImplementation((id, data) => Promise.resolve({ idPersonaje: id, ...data })),
  deleteCharacter: vi.fn().mockResolvedValue(undefined),
}));

function renderEn(ruta = '/characters') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/characters" element={<CharactersPage />} />
        <Route path="/characters/new" element={<CharacterFormPage />} />
        <Route path="/characters/:id/edit" element={<CharacterFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CharactersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra el listado de personajes y sus datos al cargar', async () => {
    renderEn();

    await waitFor(() => {
      expect(screen.getByText('Thorin')).toBeInTheDocument();
      expect(screen.getByText('Gandalf')).toBeInTheDocument();
      expect(screen.getByText(/Enano/i)).toBeInTheDocument();
      expect(screen.getByText(/Humano/i)).toBeInTheDocument();
    });
  });

  it('permite filtrar personajes por clase y limpiar el filtro', async () => {
    renderEn();
    await waitFor(() => expect(screen.getByText('Thorin')).toBeInTheDocument());

    const selectFiltro = screen.getByLabelText(/Filtrar por Clase:/i);
    fireEvent.change(selectFiltro, { target: { value: '1' } });

    expect(screen.getByText('Thorin')).toBeInTheDocument();
    expect(screen.queryByText('Gandalf')).not.toBeInTheDocument();

    const btnLimpiar = screen.getByRole('button', { name: /Limpiar filtro/i });
    fireEvent.click(btnLimpiar);

    expect(screen.getByText('Gandalf')).toBeInTheDocument();
  });

  it('solicita contraseña solo cuando se selecciona una partida privada', async () => {
    renderEn();
    await waitFor(() => expect(screen.getByText('Thorin')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /\+ Crear Personaje/i }));
    expect(
      await screen.findByRole('heading', { name: 'Crear Nuevo Personaje' }),
    ).toBeInTheDocument();

    // Partida 1 es pública
    const selectPartida = screen.getByLabelText(/^Partida \*/i);
    fireEvent.change(selectPartida, { target: { value: '1' } });

    expect(screen.queryByLabelText(/Contraseña de la partida privada/i)).not.toBeInTheDocument();

    // Partida 2 es privada
    fireEvent.change(selectPartida, { target: { value: '2' } });
    expect(screen.getByLabelText(/Contraseña de la partida privada/i)).toBeInTheDocument();
  });

  it('permite a un jugador crear un personaje y muestra feedback', async () => {
    renderEn();
    await waitFor(() => expect(screen.getByText('Thorin')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /\+ Crear Personaje/i }));
    await screen.findByRole('heading', { name: 'Crear Nuevo Personaje' });

    fireEvent.change(screen.getByLabelText(/Nombre ficticio \*/i), {
      target: { value: 'Aragorn' },
    });
    fireEvent.change(screen.getByLabelText(/Raza \*/i), {
      target: { value: 'Dúnadan' },
    });
    fireEvent.change(screen.getByLabelText(/Clase de personaje \*/i), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText(/^Partida \*/i), {
      target: { value: '1' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear Personaje' }));

    await waitFor(() => {
      expect(screen.getByText(/Personaje creado correctamente/i)).toBeInTheDocument();
    });
  });

  it('deselecciona y cierra la ficha de personaje al filtrar por una clase diferente', async () => {
    renderEn();
    await waitFor(() => expect(screen.getByText('Thorin')).toBeInTheDocument());

    // Seleccionamos Thorin (Guerrero, idClase: 1)
    fireEvent.click(screen.getByText('Thorin'));
    expect(screen.getByText('Ficha de Personaje #1')).toBeInTheDocument();

    // Filtramos por Mago (idClase: 2)
    const selectFiltro = screen.getByLabelText(/Filtrar por Clase:/i);
    fireEvent.change(selectFiltro, { target: { value: '2' } });

    // La ficha de Thorin debe cerrarse automáticamente
    expect(screen.queryByText('Ficha de Personaje #1')).not.toBeInTheDocument();
  });
});
