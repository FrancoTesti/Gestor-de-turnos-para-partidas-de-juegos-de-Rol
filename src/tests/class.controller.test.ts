import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ClassController } from '../controllers/class.controller';
import { ClassService } from '../services/class.service';
import type { Request, Response } from 'express';
import { handleErrors } from '../shared/error-handler';

describe('ClassController', () => {
  let mockService: Partial<ClassService>;
  let controller: ClassController;
  let req: Partial<Request>;
  let res: Partial<Response>;

  // Igual que Express 5: lo que el controlador lanza termina en el middleware de errores.
  const run = (action: Promise<void>) =>
    action.catch((error: unknown) => handleErrors(error, req as Request, res as Response, vi.fn()));

  beforeEach(() => {
    mockService = {
      getAll: vi.fn(),
      getById: vi.fn(),
      createClass: vi.fn(),
      updateClass: vi.fn(),
      deleteClass: vi.fn(),
    };
    controller = new ClassController(mockService as ClassService);

    req = {
      params: {},
      body: {},
    };

    res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };
  });

  describe('getAll', () => {
    it('debe responder 200 con la lista de clases', async () => {
      const mockClases = [
        { idClase: 1, nombreClase: 'Guerrero', descripcionClase: 'Luchador cuerpo a cuerpo' },
      ];
      vi.mocked(mockService.getAll!).mockResolvedValue(mockClases);

      await run(controller.getAll(req as Request, res as Response));

      expect(res.json).toHaveBeenCalledWith(mockClases);
    });

    it('debe responder 500 y un mensaje de error si el servicio lanza un error', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(mockService.getAll!).mockRejectedValue(new Error('Database error'));

      await run(controller.getAll(req as Request, res as Response));

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ message: 'No se pudo completar la operación' });
      consoleErrorSpy.mockRestore();
    });
  });
});
