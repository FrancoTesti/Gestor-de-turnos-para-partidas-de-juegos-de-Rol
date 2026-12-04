export interface Usuario {
  idUsuario: number; // CP
  nombreUsuario: string;
  imagen: string; // link a la imagen
  nickname: string;
  tituloDonador?: string | null;
}

export interface Jugador {
  idUsuario: number; // CP, y CF -> Usuario(idUsuario) NN
  estado: boolean;
}

export interface Anfitrion {
  idUsuario: number; // CP, y CF -> Usuario(idUsuario) NN
  cantPartidasActuales: number;
  karma: number;
}

export interface Partida {
  idPartida: number; // CP
  nombre: string;
  estado: boolean;
  limiteJugadores: number;
  contrasena: string;
  idUsuarioAnfitrion: number; // CF -> Anfitrion(idUsuario) NN
}

export interface Sesion {
  idPartida: number; // CP, y CF -> Partida(idPartida) NN
  numSesion: number; // CP
  duracionSesion: number;
  cantJugadores: number;
  estadoSesion: number; // 1 = en curso, 2 = finalizada
}

export interface Mision {
  idPartida: number; // CP, y CF -> Sesion(idPartida, numSesion) NN
  numSesion: number; // CP, y CF -> Sesion(idPartida, numSesion) NN
  numMision: number; // CP
  descripcion: string;
  dineroTotal: number;
  xpTotal: number;
  // Monto que recibió CADA participante al completarse (reparto en partes iguales).
  xpOtorgadoJugadores: number;
  dineroOtorgadoAJugadores: number;
  asistenciaGrupoGrande: number;
  estado: boolean; // true = completada
}

export interface Clase {
  idClase: number; // CP
  nombreClase: string;
  descripcionClase: string;
}

export interface Tienda {
  idTienda: number; // CP
  claseTienda: string;
  nombre: string;
  idClase: number | null; // CF -> Clase(idClase) (opcional)
  idPartida?: number | null; // CF -> Partida(idPartida) (opcional)
  partidaNombre?: string;
}

export interface Personaje {
  idPersonaje: number; // CP
  nombreFicticio: string;
  raza: string;
  xp: number;
  nivel: number;
  dinero: number;
  idClase: number; // CF -> Clase(idClase) NN
  claseNombre?: string;
  idUsuarioJugador: number; // CF -> Jugador(idUsuario) NN
  jugadorNombre?: string;
  idPartida: number; // CF -> Partida(idPartida) NN
  partidaNombre?: string;
}

export interface Inventario {
  idPersonaje: number; // CP, y CF -> Personaje(idPersonaje) NN
  numInventario: number; // CP
  cantidadEspacio: number;
}

export interface Personaje_Sesion {
  idPersonaje: number; // CP, y CF -> Personaje(idPersonaje) NN
  idPartida: number; // CP, y CF -> Sesion(idPartida, numSesion) NN
  numSesion: number; // CP, y CF -> Sesion(idPartida, numSesion) NN
  dioKarma: boolean;
}

export interface Objeto {
  idObjeto: number; // CP
  valor: number;
  descripcion: string;
  nombre: string;
  nivelObjeto: number;
  tipoObjeto: string;
  esUnico: boolean;
  idTienda: number | null; // CF -> Tienda(idTienda) (opcional)
  idPersonaje: number | null; // CF -> Inventario(idPersonaje, numInventario) (opcional)
  numInventario: number | null; // CF -> Inventario(idPersonaje, numInventario) (opcional)
  posicion: number;
}

export interface BaseDetailProps<T = void> {
  onVolver?: () => void;
  onCerrar?: () => void;
  onEditar?: (item: T) => void;
  cargando?: boolean;
  error?: string | null;
}

export const DONATION_TITLES = ['Plebeyo', 'Mecenas', 'Artesano', 'Pícaro', 'Magnate'] as const;
export type DonationTitle = (typeof DONATION_TITLES)[number];

export interface DonacionPublica {
  idDonacion: number;
  idUsuario: number;
  nickname: string;
  nombreUsuario: string;
  imagen: string;
  esAnfitrion: boolean;
  esJugador: boolean;
  tituloDonador: string | null;
  monto: number;
  mensaje: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  fecha: string;
}

export interface LeaderboardEntry {
  idUsuario: number;
  nickname: string;
  nombreUsuario: string;
  esAnfitrion: boolean;
  esJugador: boolean;
  tituloDonador: string | null;
  cantidadDonaciones: number;
  montoTotal: number;
}

export interface LeaderboardResponse {
  porCantidad: LeaderboardEntry[];
  porMonto: LeaderboardEntry[];
}

export interface ResumenDonador {
  totalDonado: number;
  cantidadDonaciones: number;
  tituloMaximo: DonationTitle | null;
  titulosDisponibles: DonationTitle[];
  tituloActual: string | null;
}

export interface ExchangeRate {
  casa: string;
  nombre: string;
  compra: number;
  venta: number;
  fechaActualizacion: string;
}

export interface RpgDonationUnit {
  id: 'vampiro' | 'barbaro' | 'vikingo' | 'elfo' | 'duende';
  clase: string;
  valorUsd: number;
  cantidad: number;
  etiqueta: string;
}

export interface RpgTierPreset {
  id: 'vampiro' | 'barbaro' | 'vikingo' | 'elfo' | 'duende';
  clase: string;
  valorUsd: number;
  valorArsEstimado: number;
  objeto: string;
}

export interface FundingProgress {
  metaUsd: number;
  metaArs: number;
  unidadBaseUsd: number;
  totalRecaudadoArs: number;
  totalRecaudadoUsd: number;
  porcentaje: number;
  metaAlcanzada: boolean;
  unidadesBaseVampiro: number;
  desgloseUnidades: RpgDonationUnit[];
  mensajeAleatorio: string;
  presetsRoleros: RpgTierPreset[];
  cotizacionActiva: ExchangeRate;
  cotizacionesDisponibles: ExchangeRate[];
  fuenteCotizacion: 'dolarapi' | 'fallback';
}

export interface DonationsOverview {
  donadores: DonacionPublica[];
  miResumen: ResumenDonador;
  mercadoPagoConfigurado: boolean;
  progresoMeta: FundingProgress;
}

export interface DonationPreferenceResponse {
  idDonacion: number;
  preferenceId: string;
  initPoint: string;
  modoSimulacion: boolean;
}
