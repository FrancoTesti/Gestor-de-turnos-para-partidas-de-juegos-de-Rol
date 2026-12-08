import {
  Collection,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryKey,
  PrimaryKeyProp,
  Property,
} from '@mikro-orm/core';
import { Partida } from './Match.entity';
import { Mision } from './Mission.entity';

// CP compuesta: (idPartida, numSesion). La partida es parte de la clave.
@Entity({ tableName: 'sesiones' })
export class Sesion {
  @ManyToOne({ entity: () => Partida, primary: true, fieldName: 'idPartida' })
  partida!: Partida;

  // La asigna la app (sesion 1, 2, 3... dentro de cada partida), no es autoincrement
  @PrimaryKey({ type: 'number', autoincrement: false })
  numSesion!: number;

  @Property({ type: 'number' })
  duracionSesion!: number;

  @Property({ type: 'number' })
  cantJugadores!: number;

  // 1 = en curso, 2 = finalizada
  @Property({ type: 'number' })
  estadoSesion!: number;

  // Una sesión tiene muchas misiones; cada misión es débil de una única sesión (su CP incluye la
  // de la sesión), así que no se reutiliza entre sesiones. Lado inverso: no agrega columnas a la BD.
  @OneToMany(() => Mision, (mision) => mision.sesion)
  misiones = new Collection<Mision>(this);

  [PrimaryKeyProp]?: ['partida', 'numSesion'];
}

export const Session = Sesion;
export type Session = Sesion;
