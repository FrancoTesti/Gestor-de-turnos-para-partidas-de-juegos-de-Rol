import { Entity, ManyToOne, OptionalProps, PrimaryKey, Property } from '@mikro-orm/core';
import { Usuario } from './User.entity';

export type EstadoDonacion = 'pendiente' | 'aprobada' | 'rechazada';

@Entity({ tableName: 'donaciones' })
export class Donacion {
  [OptionalProps]?:
    | 'idDonacion'
    | 'estado'
    | 'esAnonima'
    | 'mensaje'
    | 'mercadoPagoPreferenceId'
    | 'mercadoPagoPaymentId'
    | 'fecha';

  @PrimaryKey({ type: 'number', autoincrement: true })
  idDonacion!: number;

  @ManyToOne({ entity: () => Usuario, fieldName: 'idUsuario', deleteRule: 'cascade' })
  usuario!: Usuario;

  @Property({ type: 'double' })
  monto!: number;

  @Property({ type: 'boolean', default: false })
  esAnonima: boolean = false;

  @Property({ type: 'string', length: 20, default: 'pendiente' })
  estado: EstadoDonacion = 'pendiente';

  @Property({ type: 'string', length: 120, nullable: true })
  mercadoPagoPreferenceId?: string | null;

  @Property({ type: 'string', length: 120, nullable: true, unique: true })
  mercadoPagoPaymentId?: string | null;

  @Property({ type: 'string', length: 300, default: '' })
  mensaje: string = '';

  @Property({ type: 'Date' })
  fecha: Date = new Date();
}

export const Donation = Donacion;
export type Donation = Donacion;
