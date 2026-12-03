import { useCallback, useEffect, useState } from 'react';

export interface Carga<T> {
  datos: T | null;
  cargando: boolean;
  error: string;
  recargar: () => void;
}

interface Estado<T> {
  datos: T | null;
  error: string;
  // Identifica a qué pedido corresponde el resultado guardado.
  origen: unknown;
  revision: number;
}

/**
 * Carga datos bajo demanda: recién cuando se monta la vista que los necesita.
 * `cargar` debe tener identidad estable (función de módulo o `useCallback`):
 * cuando cambia, se vuelve a pedir. Si falla, deja el mensaje en `error`
 * para que la vista lo muestre y ofrezca reintentar con `recargar`.
 */
export function useCarga<T>(cargar: () => Promise<T>): Carga<T> {
  const [estado, setEstado] = useState<Estado<T>>({
    datos: null,
    error: '',
    origen: null,
    revision: -1,
  });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let activo = true;
    const ejecutar = async () => {
      try {
        const datos = await cargar();
        if (activo) setEstado({ datos, error: '', origen: cargar, revision });
      } catch (e) {
        if (activo) {
          const error = e instanceof Error ? e.message : 'No se pudieron cargar los datos.';
          // Se conservan los datos anteriores: un fallo al refrescar no vacía la pantalla.
          setEstado((previo) => ({ datos: previo.datos, error, origen: cargar, revision }));
        }
      }
    };
    void ejecutar();
    return () => {
      activo = false;
    };
  }, [cargar, revision]);

  const recargar = useCallback(() => setRevision((valor) => valor + 1), []);

  const cargando = estado.origen !== cargar || estado.revision !== revision;
  return { datos: estado.datos, cargando, error: cargando ? '' : estado.error, recargar };
}
