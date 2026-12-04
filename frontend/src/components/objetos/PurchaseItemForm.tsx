import { useState } from 'react';
import { z } from 'zod';
import type { Personaje, Inventario } from '../../interfaces';
import type { BuyItemData, PublicItem } from '../../services/item.service';
import { NoticeModal, CoinIcon } from '../ui';
import './items.css';

const compraSchema = z.object({
  idPersonaje: z.number().int().positive('Seleccioná un personaje.'),
  numInventario: z.number().int().min(1, 'El número de inventario debe ser mayor o igual a 1.'),
  posicion: z.number().int().min(0, 'La posición debe ser mayor o igual a 0.'),
});
type ErroresCompra = Partial<Record<keyof z.infer<typeof compraSchema>, string>>;

export interface PurchaseItemFormProps {
  objeto: PublicItem;
  personajes: Personaje[];
  inventarios?: Inventario[];
  onComprar: (data: BuyItemData) => Promise<void> | void;
  onCancelar: () => void;
}

export function PurchaseItemForm({
  objeto,
  personajes,
  inventarios,
  onComprar,
  onCancelar,
}: PurchaseItemFormProps) {
  const [idPersonaje, setIdPersonaje] = useState(personajes[0]?.idPersonaje ?? 0);
  const [numInventario, setNumInventario] = useState(1);
  const [posicion, setPosicion] = useState(0);
  const [comprando, setComprando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [erroresCampo, setErroresCampo] = useState<ErroresCompra>({});
  const [errorAvisoModal, setErrorAvisoModal] = useState<string | null>(null);

  const personajeSeleccionado = personajes.find((p) => p.idPersonaje === idPersonaje);
  const saldoActual = personajeSeleccionado ? personajeSeleccionado.dinero : 0;
  const saldoRestante = saldoActual - objeto.valor;
  const saldoInsuficiente = saldoActual < objeto.valor;
  const nivelInsuficiente = Boolean(
    personajeSeleccionado && personajeSeleccionado.nivel < objeto.nivelObjeto,
  );

  const disponibles = inventarios?.filter((i) => i.idPersonaje === idPersonaje);
  const elegido = disponibles?.find((i) => i.numInventario === numInventario);

  async function handleSubmit(evento: React.FormEvent): Promise<void> {
    evento.preventDefault();
    setError(null);
    setErroresCampo({});
    if (saldoInsuficiente || nivelInsuficiente) return;

    const validacion = compraSchema.safeParse({ idPersonaje, numInventario, posicion });
    if (!validacion.success) {
      const errs: ErroresCompra = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresCompra;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErroresCampo(errs);
      return;
    }

    setComprando(true);
    try {
      await onComprar(validacion.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al realizar la compra';
      setError(msg);
      setErrorAvisoModal(msg);
    } finally {
      setComprando(false);
    }
  }

  return (
    <form className="compra-formulario" onSubmit={(evento) => void handleSubmit(evento)}>
      <h3>Comprar {objeto.nombre}</h3>
      <p className="compra-precio compra-precio-display">
        Precio del objeto:{' '}
        <strong>
          <CoinIcon size={14} /> ${objeto.valor}
        </strong>
      </p>

      {error && (
        <p className="detalle-error" role="alert">
          {error}
        </p>
      )}

      {personajes.length === 0 ? (
        <p className="detalle-error" role="alert">
          No hay personajes disponibles para realizar la compra.
        </p>
      ) : (
        <>
          <label>
            Personaje
            <select
              value={idPersonaje}
              onChange={(e) => {
                const id = Number(e.target.value);
                setIdPersonaje(id);
                setNumInventario(
                  inventarios?.find((i) => i.idPersonaje === id)?.numInventario ?? 1,
                );
                setPosicion(0);
              }}
              disabled={comprando}
            >
              {personajes.map((personaje) => (
                <option key={personaje.idPersonaje} value={personaje.idPersonaje}>
                  {personaje.nombreFicticio} — Saldo: ${personaje.dinero}
                </option>
              ))}
            </select>
          </label>

          <div
            className={`saldo-resumen ${saldoInsuficiente ? 'saldo-insuficiente' : 'saldo-suficiente'}`}
          >
            <p className="saldo-linea">
              Saldo actual:{' '}
              <strong>
                <CoinIcon size={14} />${saldoActual}
              </strong>
            </p>
            <p className={`saldo-linea ${saldoInsuficiente ? 'saldo-error' : 'saldo-ok'}`}>
              Saldo después de la compra:{' '}
              <strong>
                <CoinIcon size={14} />${saldoRestante}
              </strong>
            </p>
            {saldoInsuficiente && (
              <p role="alert" className="saldo-alerta">
                Saldo insuficiente. Te faltan ${objeto.valor - saldoActual} monedas.
              </p>
            )}
            {nivelInsuficiente && (
              <p role="alert" className="saldo-alerta">
                Nivel insuficiente: tu personaje es nivel {personajeSeleccionado?.nivel} y el objeto
                requiere nivel {objeto.nivelObjeto}.
              </p>
            )}
          </div>

          <label>
            Número de inventario
            {disponibles ? (
              <select
                required
                value={elegido ? numInventario : ''}
                onChange={(e) => {
                  setNumInventario(Number(e.target.value));
                  setPosicion(0);
                }}
              >
                <option value="">Elegir inventario</option>
                {disponibles.map((i) => (
                  <option key={i.numInventario} value={i.numInventario}>
                    Inventario #{i.numInventario} ({i.cantidadEspacio} espacios)
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="number"
                min="1"
                step="1"
                value={numInventario}
                onChange={(e) => setNumInventario(Number(e.target.value))}
                disabled={comprando}
              />
            )}
            {erroresCampo.numInventario && (
              <span className="campo-error">{erroresCampo.numInventario}</span>
            )}
          </label>
          <label>
            Posición en el inventario
            <input
              type="number"
              min="0"
              max={elegido ? elegido.cantidadEspacio - 1 : undefined}
              step="1"
              value={posicion}
              onChange={(e) => {
                setPosicion(Number(e.target.value));
                setErroresCampo((prev) => ({ ...prev, posicion: undefined }));
              }}
              disabled={comprando}
            />
            {erroresCampo.posicion && <span className="campo-error">{erroresCampo.posicion}</span>}
          </label>
        </>
      )}

      <div className="compra-acciones">
        <button
          className="btn-comprar"
          type="submit"
          disabled={
            comprando ||
            personajes.length === 0 ||
            saldoInsuficiente ||
            nivelInsuficiente ||
            (disponibles !== undefined && !elegido)
          }
        >
          {comprando ? 'Comprando...' : 'Confirmar compra'}
        </button>
        <button type="button" onClick={onCancelar} disabled={comprando}>
          Cancelar
        </button>
      </div>
      <NoticeModal mensaje={errorAvisoModal} onClose={() => setErrorAvisoModal(null)} />
    </form>
  );
}
