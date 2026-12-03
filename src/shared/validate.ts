import type { RequestHandler } from 'express';
import type { ZodType, ZodTypeAny } from 'zod';

export interface FieldError {
  campo: string;
  mensaje: string;
}

// El middleware de errores la responde como HTTP 400 (con el detalle por campo si lo trae).
export class ValidationError extends Error {
  constructor(
    message: string,
    public errors?: FieldError[],
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

export const ErrorValidacion = ValidationError;

/**
 * Validador general de payloads mediante esquemas Zod.
 * Centraliza la validación de datos y lanza un único ValidationError (HTTP 400).
 */
export function validatePayload<T>(schema: ZodType<T>, data: unknown): T {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON');
  }
  const resultado = schema.safeParse(data);
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((issue) =>
        issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
      )
      .join('; ');
    throw new ValidationError(detalle || 'Datos de entrada inválidos');
  }
  return resultado.data;
}

/**
 * Middleware Express transversal que valida el body contra cualquier esquema de Zod.
 */
export function validate(schema: ZodTypeAny): RequestHandler {
  return (req, _res, next) => {
    const resultado = schema.safeParse(req.body);
    if (!resultado.success) {
      throw new ValidationError(
        'Datos de entrada inválidos',
        resultado.error.issues.map((issue) => ({
          campo: issue.path.join('.') || 'body',
          mensaje: issue.message,
        })),
      );
    }
    req.body = resultado.data;
    next();
  };
}
