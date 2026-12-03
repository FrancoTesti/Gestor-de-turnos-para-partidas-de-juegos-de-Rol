// Manejo de errores centralizado: los controladores y middlewares solo lanzan errores;
// este middleware es el único lugar que los traduce a una respuesta HTTP { message }.
import type { ErrorRequestHandler } from 'express';
import {
  ForeignKeyConstraintViolationException,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { ZodError } from 'zod';
import { HttpError } from '../security/authorization';
import { ValidationError } from './validate';
import { HostNotFoundError } from '../services/match.service';
import {
  UserNotFoundError as HostUserNotFoundError,
  HostAlreadyExistsError,
} from '../services/host.service';
import {
  UserNotFoundError as PlayerUserNotFoundError,
  PlayerAlreadyExistsError,
} from '../services/player.service';
import { NicknameInUseError } from '../services/user.service';
import { ReferenceNotFoundError } from '../services/character.service';
import {
  ItemNotFoundError,
  CharacterNotFoundError,
  InventoryNotFoundError,
  ItemNotAvailableError,
  InsufficientMoneyError,
  InventoryFullError,
  PositionOccupiedError,
  InsufficientLevelError,
} from '../services/item.service';

export const largePayloadMessage =
  'Los datos enviados superan el límite de 64 KB. Acortá el texto e intentá de nuevo.';

// Errores de dominio de los servicios: se responden con su propio mensaje.
const notFoundErrors = [
  HostNotFoundError,
  HostUserNotFoundError,
  PlayerUserNotFoundError,
  ReferenceNotFoundError,
  ItemNotFoundError,
  CharacterNotFoundError,
  InventoryNotFoundError,
];

const conflictErrors = [
  HostAlreadyExistsError,
  PlayerAlreadyExistsError,
  NicknameInUseError,
  ItemNotAvailableError,
  InsufficientMoneyError,
  InventoryFullError,
  PositionOccupiedError,
  InsufficientLevelError,
];

const fieldNames: Record<string, string> = {
  numSesion: 'número de sesión',
  idPartida: 'partida',
  duracionSesion: 'duración de sesión',
  numMision: 'número de misión',
  numInventario: 'número de inventario',
  precio: 'precio',
  limiteJugadores: 'límite de jugadores',
  dineroTotal: 'dinero',
  dinero: 'dinero',
  xpTotal: 'XP',
  xp: 'XP',
  cantidadEspacio: 'capacidad de inventario',
};

export function formatZodError(zodError: ZodError): string {
  const messagesByField = new Map<string, string>();
  for (const issue of zodError.issues) {
    const field = issue.path.join('.');
    const fieldName = fieldNames[field] ?? (field || 'valor');

    if (issue.code === 'too_big') {
      const maximum = (issue.maximum ?? 2147483647).toLocaleString('es-AR');
      if (!messagesByField.has(field) || (issue.maximum && issue.maximum < 9007199254740991)) {
        messagesByField.set(
          field,
          `El ${fieldName} es demasiado grande. Debe ser menor o igual a ${maximum}.`,
        );
      }
    } else if (issue.code === 'too_small') {
      if (field === 'idPartida' || field === 'numSesion') {
        messagesByField.set('sesion', 'Debes seleccionar una sesión en curso para la misión.');
      } else {
        messagesByField.set(
          field,
          `El ${fieldName} debe ser mayor o igual a ${issue.minimum ?? 1}.`,
        );
      }
    } else if (issue.code === 'invalid_type') {
      messagesByField.set(field, `El ${fieldName} tiene un formato o tipo inválido.`);
    } else {
      messagesByField.set(field, `${field ? field + ': ' : ''}${issue.message}`);
    }
  }
  return Array.from(messagesByField.values()).join('; ');
}

function isPayloadTooLarge(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.too.large'
  );
}

function isInstanceOfAny(
  error: unknown,
  errorClasses: Array<new (...args: never[]) => Error>,
): error is Error {
  return errorClasses.some((errorClass) => error instanceof errorClass);
}

export const handleErrors: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
  } else if (error instanceof ValidationError) {
    res.status(400).json({ message: error.message, ...(error.errors && { errors: error.errors }) });
  } else if (error instanceof ZodError) {
    res.status(400).json({ message: formatZodError(error) });
  } else if (error instanceof SyntaxError) {
    res.status(400).json({ message: 'JSON inválido' });
  } else if (isInstanceOfAny(error, notFoundErrors)) {
    res.status(404).json({ message: error.message });
  } else if (isInstanceOfAny(error, conflictErrors)) {
    res.status(409).json({ message: error.message });
  } else if (error instanceof UniqueConstraintViolationException) {
    res.status(409).json({ message: 'Ese registro ya existe' });
  } else if (error instanceof ForeignKeyConstraintViolationException) {
    res.status(409).json({
      message: 'El registro tiene datos relacionados. Resolvé esas relaciones antes de eliminarlo.',
    });
  } else if (isPayloadTooLarge(error)) {
    // express.json rechaza los cuerpos de más de 64 KB con este tipo.
    res.status(413).json({ message: largePayloadMessage });
  } else {
    console.error(error);
    res.status(500).json({ message: 'No se pudo completar la operación' });
  }
};
