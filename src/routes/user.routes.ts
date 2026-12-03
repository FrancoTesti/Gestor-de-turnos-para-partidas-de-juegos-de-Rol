import { Router } from 'express';
import { UserController } from '../controllers/user.controller';
import { UserService } from '../services/user.service';
import { UserRepository } from '../repositories/user.repository';
import { EntityManager } from '@mikro-orm/core';
import { validate } from '../shared/validate';
import { createUserSchema, updateUserSchema } from '../schemas/user.schema';
import { requireOwnUser, requireCreateUserAsAnfitrion } from '../security/authorization';

export function createUserRouter(em: EntityManager): Router {
  const router = Router();
  const userRepository = new UserRepository(em);
  const userService = new UserService(userRepository);
  const userController = new UserController(userService);

  router.get('/', (req, res) => userController.getAll(req, res));
  router.get('/:id', (req, res) => userController.getById(req, res));

  router.post('/', requireCreateUserAsAnfitrion, validate(createUserSchema), (req, res) =>
    userController.createUser(req, res),
  );
  router.put('/:id', requireOwnUser('id'), validate(updateUserSchema), (req, res) =>
    userController.updateUser(req, res),
  );
  router.delete('/:id', requireOwnUser('id'), (req, res) => userController.deleteUser(req, res));

  return router;
}
