import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, beforeEach, describe, it, expect } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClassesPage } from '../ClassesPage';
import { ClassFormPage } from '../ClassFormPage';
import type { Clase } from '../../interfaces';

const mocks = vi.hoisted(() => {
  const mockClases: Clase[] = [
    { idClase: 1, nombreClase: 'Guerrero', descripcionClase: 'Fuerza y combate con espadas' },
    { idClase: 2, nombreClase: 'Mago', descripcionClase: 'Lanza conjuros arcanos poderosos' },
  ];
  return { mockClases };
});

vi.mock('../../context/UserContext', () => ({
  useUser: () => ({
    usuarioLogueado: { idUsuario: 1, nickname: 'master' },
    rolDe: (id: number) => (id === 1 ? 'anfitrion' : 'jugador'),
  }),
}));

vi.mock('../../services/class.service', () => ({
  getClasses: vi.fn().mockImplementation(() => Promise.resolve(mocks.mockClases)),
  getClassById: vi.fn().mockImplementation((id: number) => {
    const found = mocks.mockClases.find((c) => c.idClase === id);
    return found ? Promise.resolve(found) : Promise.reject(new Error('Clase no encontrada'));
  }),
  createClass: vi.fn().mockImplementation((data) => Promise.resolve({ idClase: 3, ...data })),
  updateClass: vi.fn().mockImplementation((id, data) => Promise.resolve({ idClase: id, ...data })),
  deleteClass: vi.fn().mockResolvedValue(undefined),
}));

// La vista (listado / formulario) usa componentes separados por ruta, igual que en App.tsx.
function renderEn(ruta = '/classes') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/classes" element={<ClassesPage />} />
        <Route path="/classes/new" element={<ClassFormPage />} />
        <Route path="/classes/:id/edit" element={<ClassFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ClassesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra el listado de clases y el encabezado al cargar', async () => {
    renderEn();

    await waitFor(() => {
      expect(screen.getByText('Guerrero')).toBeInTheDocument();
      expect(screen.getByText('Mago')).toBeInTheDocument();
      expect(screen.getByText('Fuerza y combate con espadas')).toBeInTheDocument();
    });
  });

  it('permite filtrar clases por texto de búsqueda', async () => {
    renderEn();
    await waitFor(() => expect(screen.getByText('Guerrero')).toBeInTheDocument());

    const inputSearch = screen.getByPlaceholderText('Nombre o descripción');
    fireEvent.change(inputSearch, { target: { value: 'conjuros' } });

    expect(screen.getByText('Mago')).toBeInTheDocument();
    expect(screen.queryByText('Guerrero')).not.toBeInTheDocument();

    const btnQuitar = screen.getByRole('button', { name: 'Quitar filtro' });
    fireEvent.click(btnQuitar);

    expect(screen.getByText('Guerrero')).toBeInTheDocument();
  });

  it('permite a un anfitrión crear una nueva clase', async () => {
    renderEn();
    await waitFor(() => expect(screen.getByText('Guerrero')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /\+ Nueva Clase/i }));
    expect(screen.getByRole('heading', { name: /Crear Nueva Clase/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nombre de la Clase/i), {
      target: { value: 'Pícaro' },
    });
    fireEvent.change(screen.getByLabelText(/Descripción de la Clase/i), {
      target: { value: 'Sigilo y ataques furtivos' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear Clase' }));

    await waitFor(() => {
      expect(screen.getByText(/Clase creada correctamente/i)).toBeInTheDocument();
    });
  });

  it('permite seleccionar una clase para ver su detalle', async () => {
    renderEn();
    await waitFor(() => expect(screen.getByText('Guerrero')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Guerrero'));

    await waitFor(() => {
      expect(screen.getByText('Cerrar detalle')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Cerrar detalle'));
    expect(screen.queryByText('Cerrar detalle')).not.toBeInTheDocument();
  });

  it('abre el formulario de edición con los datos de la clase al entrar por /classes/:id/edit', async () => {
    renderEn('/classes/2/edit');

    expect(await screen.findByRole('heading', { name: /Editar Clase/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de la Clase/i)).toHaveValue('Mago');

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('Guerrero')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Editar Clase/i })).not.toBeInTheDocument();
  });
});
