/**
 * Utilidad centralizada para parseo y validación de IDs numéricos de rutas y parámetros.
 * Cumple con el principio DRY (Don't Repeat Yourself) para evitar duplicación en controladores.
 */

export function getId(idParam: string | string[] | undefined | null): number | null {
  const str = Array.isArray(idParam) ? idParam[0] : idParam;
  if (!str || !/^\d+$/.test(str)) {
    return null;
  }
  const id = Number(str);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export const obtenerId = getId;
export const parseId = getId;
