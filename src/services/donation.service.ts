import { EntityManager } from '@mikro-orm/core';
import { Donacion } from '../entities/Donation.entity';
import { Usuario } from '../entities/User.entity';
import { HttpError } from '../security/authorization';
import type {
  ConfirmDonationInput,
  CreateDonationInput,
  SelectDonationTitleInput,
} from '../schemas/donation.schema';
import type {
  DonationPreferenceResponseDTO,
  DonationPublicDTO,
  DonationsOverviewDTO,
  DonorSummaryDTO,
  LeaderboardEntryDTO,
  LeaderboardResponseDTO,
} from '../types/donation.dto';
import {
  canUseDonationTitle,
  highestDonationTitle,
  unlockedDonationTitles,
} from './donation.rules';
import { buildFundingProgress } from './donation.flavor';
import { DolarApiClient, type ExchangeRateGateway } from './dolarapi.client';
import { MercadoPagoClient, type MercadoPagoGateway } from './mercadopago.client';

interface PublicDonationRow {
  idDonacion: number;
  idUsuario: number;
  nickname: string;
  nombreUsuario: string;
  imagen: string;
  tituloDonador: string | null;
  esAnfitrion: boolean;
  esJugador: boolean;
  monto: number;
  mensaje: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  fecha: Date | string;
}

interface LeaderboardRow {
  idUsuario: number;
  nickname: string;
  nombreUsuario: string;
  tituloDonador: string | null;
  esAnfitrion: boolean;
  esJugador: boolean;
  cantidadDonaciones: number;
  montoTotal: number;
}

interface SummaryRow {
  cantidadDonaciones: number;
  totalDonado: number;
}

interface TotalApprovedRow {
  totalRecaudado: number;
}

const PUBLIC_DONATIONS_QUERY = `
  SELECT
    don."idDonacion" AS "idDonacion",
    usu."idUsuario" AS "idUsuario",
    usu."nickname" AS "nickname",
    usu."nombreUsuario" AS "nombreUsuario",
    usu."imagen" AS "imagen",
    usu."tituloDonador" AS "tituloDonador",
    (anf."idUsuario" IS NOT NULL) AS "esAnfitrion",
    (jug."idUsuario" IS NOT NULL) AS "esJugador",
    don."monto"::float AS "monto",
    don."mensaje" AS "mensaje",
    don."estado" AS "estado",
    don."fecha" AS "fecha"
  FROM "donaciones" don
  INNER JOIN "usuarios" usu ON usu."idUsuario" = don."idUsuario"
  LEFT JOIN "anfitriones" anf ON anf."idUsuario" = usu."idUsuario"
  LEFT JOIN "jugadores" jug ON jug."idUsuario" = usu."idUsuario"
  WHERE don."estado" = 'aprobada'
    AND don."esAnonima" = false
  ORDER BY don."fecha" DESC, don."idDonacion" DESC
`;

const LEADERBOARD_BY_COUNT_QUERY = `
  SELECT
    usu."idUsuario" AS "idUsuario",
    usu."nickname" AS "nickname",
    usu."nombreUsuario" AS "nombreUsuario",
    usu."tituloDonador" AS "tituloDonador",
    (anf."idUsuario" IS NOT NULL) AS "esAnfitrion",
    (jug."idUsuario" IS NOT NULL) AS "esJugador",
    COUNT(*)::int AS "cantidadDonaciones",
    COALESCE(SUM(don."monto"), 0)::float AS "montoTotal"
  FROM "donaciones" don
  INNER JOIN "usuarios" usu ON usu."idUsuario" = don."idUsuario"
  LEFT JOIN "anfitriones" anf ON anf."idUsuario" = usu."idUsuario"
  LEFT JOIN "jugadores" jug ON jug."idUsuario" = usu."idUsuario"
  WHERE don."estado" = 'aprobada'
    AND don."esAnonima" = false
  GROUP BY usu."idUsuario", usu."nickname", usu."nombreUsuario", usu."tituloDonador", anf."idUsuario", jug."idUsuario"
  ORDER BY COUNT(*) DESC, SUM(don."monto") DESC
  LIMIT 20
`;

const LEADERBOARD_BY_AMOUNT_QUERY = `
  SELECT
    usu."idUsuario" AS "idUsuario",
    usu."nickname" AS "nickname",
    usu."nombreUsuario" AS "nombreUsuario",
    usu."tituloDonador" AS "tituloDonador",
    (anf."idUsuario" IS NOT NULL) AS "esAnfitrion",
    (jug."idUsuario" IS NOT NULL) AS "esJugador",
    COUNT(*)::int AS "cantidadDonaciones",
    COALESCE(SUM(don."monto"), 0)::float AS "montoTotal"
  FROM "donaciones" don
  INNER JOIN "usuarios" usu ON usu."idUsuario" = don."idUsuario"
  LEFT JOIN "anfitriones" anf ON anf."idUsuario" = usu."idUsuario"
  LEFT JOIN "jugadores" jug ON jug."idUsuario" = usu."idUsuario"
  WHERE don."estado" = 'aprobada'
    AND don."esAnonima" = false
  GROUP BY usu."idUsuario", usu."nickname", usu."nombreUsuario", usu."tituloDonador", anf."idUsuario", jug."idUsuario"
  ORDER BY SUM(don."monto") DESC, COUNT(*) DESC
  LIMIT 20
`;

const USER_SUMMARY_QUERY = `
  SELECT
    COUNT(*)::int AS "cantidadDonaciones",
    COALESCE(SUM(don."monto"), 0)::float AS "totalDonado"
  FROM "donaciones" don
  WHERE don."idUsuario" = ?
    AND don."estado" = 'aprobada'
`;

const TOTAL_APPROVED_QUERY = `
  SELECT
    COALESCE(SUM(don."monto"), 0)::float AS "totalRecaudado"
  FROM "donaciones" don
  WHERE don."estado" = 'aprobada'
`;

function mapPublicDonation(row: PublicDonationRow): DonationPublicDTO {
  return {
    idDonacion: Number(row.idDonacion),
    idUsuario: Number(row.idUsuario),
    nickname: row.nickname,
    nombreUsuario: row.nombreUsuario,
    imagen: row.imagen ?? '',
    esAnfitrion: Boolean(row.esAnfitrion),
    esJugador: Boolean(row.esJugador),
    tituloDonador: row.tituloDonador ?? null,
    monto: Number(row.monto),
    mensaje: row.mensaje ?? '',
    estado: row.estado,
    fecha: row.fecha instanceof Date ? row.fecha.toISOString() : String(row.fecha),
  };
}

function mapLeaderboardEntry(row: LeaderboardRow): LeaderboardEntryDTO {
  return {
    idUsuario: Number(row.idUsuario),
    nickname: row.nickname,
    nombreUsuario: row.nombreUsuario,
    esAnfitrion: Boolean(row.esAnfitrion),
    esJugador: Boolean(row.esJugador),
    tituloDonador: row.tituloDonador ?? null,
    cantidadDonaciones: Number(row.cantidadDonaciones),
    montoTotal: Number(row.montoTotal),
  };
}

export class DonationService {
  constructor(
    private em: EntityManager,
    private mercadoPago: MercadoPagoGateway = new MercadoPagoClient(),
    private exchangeRates: ExchangeRateGateway = new DolarApiClient(),
  ) {}

  async getOverview(idUsuario: number, casaDolar = 'oficial'): Promise<DonationsOverviewDTO> {
    const [donadores, miResumen, totalRecaudadoArs, rateSnapshot] = await Promise.all([
      this.getPublicDonations(),
      this.getUserSummary(idUsuario),
      this.getTotalApprovedArs(),
      this.exchangeRates.getRates(),
    ]);

    const casaNormalizada = casaDolar.trim().toLowerCase();
    const cotizacionActiva =
      rateSnapshot.cotizaciones.find((item) => item.casa === casaNormalizada) ??
      rateSnapshot.cotizaciones.find((item) => item.casa === 'oficial') ??
      rateSnapshot.cotizaciones[0];

    const progresoMeta = buildFundingProgress(
      totalRecaudadoArs,
      cotizacionActiva,
      rateSnapshot.cotizaciones,
      rateSnapshot.fuente,
    );

    return {
      donadores,
      miResumen,
      mercadoPagoConfigurado: this.mercadoPago.isConfigured(),
      progresoMeta,
    };
  }

  async getTotalApprovedArs(): Promise<number> {
    const [row] = await this.em.getConnection().execute<TotalApprovedRow[]>(TOTAL_APPROVED_QUERY);
    return Number(row?.totalRecaudado ?? 0);
  }

  async getPublicDonations(): Promise<DonationPublicDTO[]> {
    const rows = await this.em.getConnection().execute<PublicDonationRow[]>(PUBLIC_DONATIONS_QUERY);
    return rows.map(mapPublicDonation);
  }

  async getLeaderboard(): Promise<LeaderboardResponseDTO> {
    const [byCountRows, byAmountRows] = await Promise.all([
      this.em.getConnection().execute<LeaderboardRow[]>(LEADERBOARD_BY_COUNT_QUERY),
      this.em.getConnection().execute<LeaderboardRow[]>(LEADERBOARD_BY_AMOUNT_QUERY),
    ]);

    return {
      porCantidad: byCountRows.map(mapLeaderboardEntry),
      porMonto: byAmountRows.map(mapLeaderboardEntry),
    };
  }

  async getUserSummary(idUsuario: number): Promise<DonorSummaryDTO> {
    const usuario = await this.em.findOne(Usuario, { idUsuario });
    if (!usuario) {
      throw new HttpError(404, 'Usuario no encontrado');
    }

    const [summaryRow] = await this.em
      .getConnection()
      .execute<SummaryRow[]>(USER_SUMMARY_QUERY, [idUsuario]);

    const totalDonado = Number(summaryRow?.totalDonado ?? 0);
    const cantidadDonaciones = Number(summaryRow?.cantidadDonaciones ?? 0);

    return {
      totalDonado,
      cantidadDonaciones,
      tituloMaximo: highestDonationTitle(totalDonado),
      titulosDisponibles: unlockedDonationTitles(totalDonado),
      tituloActual: usuario.tituloDonador ?? null,
    };
  }

  async createPreference(
    idUsuario: number,
    input: CreateDonationInput,
    baseUrl: string,
  ): Promise<DonationPreferenceResponseDTO> {
    const usuario = await this.em.findOne(Usuario, { idUsuario });
    if (!usuario) {
      throw new HttpError(404, 'Usuario no encontrado');
    }

    const donacion = this.em.create(Donacion, {
      usuario,
      monto: input.monto,
      esAnonima: input.esAnonima,
      mensaje: input.mensaje ?? '',
      estado: 'pendiente',
      fecha: new Date(),
    });
    await this.em.flush();

    const preference = await this.mercadoPago.createPreference({
      idDonacion: donacion.idDonacion,
      monto: donacion.monto,
      nickname: usuario.nickname,
      baseUrl,
    });

    donacion.mercadoPagoPreferenceId = preference.preferenceId;
    await this.em.flush();

    return {
      idDonacion: donacion.idDonacion,
      preferenceId: preference.preferenceId,
      initPoint: preference.initPoint,
      modoSimulacion: preference.modoSimulacion,
    };
  }

  async confirmDonation(
    idUsuario: number,
    idDonacion: number,
    input: ConfirmDonationInput,
  ): Promise<{ idDonacion: number; estado: string; miResumen: DonorSummaryDTO }> {
    const donacion = await this.em.findOne(Donacion, { idDonacion }, { populate: ['usuario'] });
    if (!donacion) {
      throw new HttpError(404, 'Donación no encontrada');
    }
    if (donacion.usuario.idUsuario !== idUsuario) {
      throw new HttpError(403, 'Solo podés confirmar tus propias donaciones');
    }

    if (donacion.estado !== 'aprobada') {
      if (this.mercadoPago.isConfigured()) {
        if (!input.paymentId) {
          throw new HttpError(400, 'Falta el identificador de pago de Mercado Pago (paymentId)');
        }
        const payment = await this.mercadoPago.getPayment(input.paymentId);
        if (
          payment.externalReference &&
          Number(payment.externalReference) !== donacion.idDonacion
        ) {
          throw new HttpError(409, 'El pago no corresponde a esta donación');
        }
        if (payment.status !== 'approved') {
          donacion.estado = payment.status === 'rejected' ? 'rechazada' : 'pendiente';
          await this.em.flush();
          throw new HttpError(
            409,
            `El pago en Mercado Pago no fue aprobado (estado: ${payment.status})`,
          );
        }
        donacion.mercadoPagoPaymentId = payment.id;
        donacion.estado = 'aprobada';
      } else {
        // Modo sandbox local sin MERCADOPAGO_ACCESS_TOKEN: aprueba la donación de prueba.
        donacion.mercadoPagoPaymentId = input.paymentId ?? `sandbox-pay-${donacion.idDonacion}`;
        donacion.estado = 'aprobada';
      }
      await this.em.flush();
    }

    const miResumen = await this.getUserSummary(idUsuario);
    return {
      idDonacion: donacion.idDonacion,
      estado: donacion.estado,
      miResumen,
    };
  }

  async processWebhook(paymentId: string): Promise<{ processed: boolean; idDonacion?: number }> {
    if (!this.mercadoPago.isConfigured()) {
      return { processed: false };
    }

    const payment = await this.mercadoPago.getPayment(paymentId);
    const idDonacion = Number(payment.externalReference);
    if (!Number.isSafeInteger(idDonacion) || idDonacion <= 0) {
      return { processed: false };
    }

    const donacion = await this.em.findOne(Donacion, { idDonacion });
    if (!donacion) {
      return { processed: false };
    }

    if (payment.status === 'approved') {
      donacion.estado = 'aprobada';
      donacion.mercadoPagoPaymentId = payment.id;
      await this.em.flush();
      return { processed: true, idDonacion };
    }

    if (payment.status === 'rejected' || payment.status === 'cancelled') {
      donacion.estado = 'rechazada';
      await this.em.flush();
      return { processed: true, idDonacion };
    }

    return { processed: false, idDonacion };
  }

  async selectTitle(idUsuario: number, input: SelectDonationTitleInput): Promise<DonorSummaryDTO> {
    const usuario = await this.em.findOne(Usuario, { idUsuario });
    if (!usuario) {
      throw new HttpError(404, 'Usuario no encontrado');
    }

    const resumen = await this.getUserSummary(idUsuario);

    if (input.titulo === null) {
      usuario.tituloDonador = null;
      await this.em.flush();
      return { ...resumen, tituloActual: null };
    }

    if (resumen.cantidadDonaciones === 0 || resumen.totalDonado <= 0) {
      throw new HttpError(403, 'Debés realizar al menos una donación aprobada para usar un título');
    }

    if (!canUseDonationTitle(resumen.totalDonado, input.titulo)) {
      throw new HttpError(
        403,
        `Todavía no desbloqueaste el título "${input.titulo}". Tu total donado actual es $${resumen.totalDonado}.`,
      );
    }

    usuario.tituloDonador = input.titulo;
    await this.em.flush();
    return { ...resumen, tituloActual: input.titulo };
  }
}
