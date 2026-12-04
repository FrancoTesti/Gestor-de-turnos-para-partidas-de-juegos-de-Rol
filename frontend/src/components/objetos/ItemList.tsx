import { useMemo } from 'react';
import type { ItemPublic, ObjetoPublico } from '../../services/item.service';
import { Loading } from '../ui/Loading';
import { CoinIcon, StarIcon } from '../ui';
import './items.css';
import './ItemList.inline.css';

export interface ItemListProps {
  objetos: (ItemPublic | ObjetoPublico)[];
  seleccionadoId?: number;
  cargando?: boolean;
  onSeleccionar: (objeto: ItemPublic) => void;
  onEditar?: (objeto: ItemPublic) => void;
  onEliminar?: (objeto: ItemPublic) => void;
}

export function ItemList({
  objetos,
  seleccionadoId,
  cargando,
  onSeleccionar,
  onEditar,
  onEliminar,
}: ItemListProps) {
  const sortedItems = useMemo(() => {
    return [...objetos].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, undefined, { sensitivity: 'base' }),
    );
  }, [objetos]);

  if (cargando) return <Loading message="Cargando objetos..." />;
  if (sortedItems.length === 0)
    return <p className="estado-lista">No hay objetos que coincidan con los filtros.</p>;

  return (
    <div className="objeto-grid">
      {sortedItems.map((objeto) => {
        const tooltipText = `ID: #${objeto.idObjeto}\nNombre: ${objeto.nombre}\nDescripción: ${objeto.descripcion || 'Sin descripción'}\nTipo: ${objeto.tipoObjeto}\nNivel: ${objeto.nivelObjeto}\nValor: ${objeto.valor}\nCualidad: ${objeto.esUnico ? 'Único' : 'Estándar'}`;

        return (
          <article
            key={objeto.idObjeto}
            className={`objeto-card ${seleccionadoId === objeto.idObjeto ? 'seleccionado' : ''}`}
            title={tooltipText}
          >
            <button
              className="objeto-card-contenido item-list-s1"
              type="button"
              onClick={() => onSeleccionar(objeto as ItemPublic)}
              title={tooltipText}
            >
              {/* Arriba de todo: Tipo de item */}
              <div className="item-list-s2">
                <span className="objeto-tipo">{objeto.tipoObjeto}</span>
              </div>

              {/* Mismo nivel: Nombre a la izquierda y Precio a la derecha */}
              <div className="item-list-s3">
                <h3 className="item-list-s4">{objeto.nombre}</h3>
                <span className="item-list-s5">
                  <CoinIcon size={14} /> ${objeto.valor}
                </span>
              </div>

              {/* Descripción si existe */}
              {objeto.descripcion && <p className="item-list-s6">{objeto.descripcion}</p>}

              {/* Abajo: ID, Nivel, Único */}
              <div className="item-list-s7">
                <span>ID: #{objeto.idObjeto}</span>
                <span>•</span>
                <span>Nivel {objeto.nivelObjeto}</span>
                {objeto.esUnico && (
                  <>
                    <span>•</span>
                    <span className="badge-unico item-list-s8">
                      <StarIcon size={12} /> Único
                    </span>
                    {objeto.idPersonaje !== null && (
                      <span className="badge-comprado item-list-s9">Ya comprado</span>
                    )}
                  </>
                )}
              </div>
            </button>
            {(onEditar || onEliminar) && objeto.idPersonaje === null && (
              <div className="objeto-acciones">
                {onEditar && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onEditar(objeto as ItemPublic)}
                  >
                    Editar
                  </button>
                )}
                {onEliminar && (
                  <button
                    type="button"
                    className="btn-danger peligro"
                    onClick={() => onEliminar(objeto as ItemPublic)}
                  >
                    Eliminar
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
