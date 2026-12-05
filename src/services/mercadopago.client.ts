import { HttpError } from '../security/authorization';

export interface MercadoPagoPreferenceInput {
  idDonacion: number;
  monto: number;
  nickname: string;
  baseUrl: string;
}

export interface MercadoPagoPreferenceResult {
  preferenceId: string;
  initPoint: string;
  modoSimulacion: boolean;
}

export interface MercadoPagoPaymentInfo {
  id: string;
  status: string;
  externalReference: string | null;
  transactionAmount: number;
}

export interface MercadoPagoGateway {
  isConfigured(): boolean;
  createPreference(input: MercadoPagoPreferenceInput): Promise<MercadoPagoPreferenceResult>;
  getPayment(paymentId: string): Promise<MercadoPagoPaymentInfo>;
}

const MERCADOPAGO_API_BASE = 'https://api.mercadopago.com';

interface RawPreferenceResponse {
  id?: string;
  init_point?: string;
  sandbox_init_point?: string;
}

interface RawPaymentResponse {
  id?: string | number;
  status?: string;
  external_reference?: string | null;
  transaction_amount?: number;
}

/**
 * Cliente HTTP para la API oficial de Mercado Pago Checkout Pro.
 * Si MERCADOPAGO_ACCESS_TOKEN no está definido en el entorno (desarrollo local o pruebas),
 * opera en modo simulación sandbox para poder probar el circuito completo sin credenciales reales.
 */
export class MercadoPagoClient implements MercadoPagoGateway {
  private get accessToken(): string | undefined {
    const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
    return token && token.length > 0 ? token : undefined;
  }

  isConfigured(): boolean {
    return Boolean(this.accessToken);
  }

  async createPreference(input: MercadoPagoPreferenceInput): Promise<MercadoPagoPreferenceResult> {
    const token = this.accessToken;
    const cleanBase = input.baseUrl.replace(/\/+$/, '');

    if (!token) {
      const preferenceId = `sandbox-pref-${input.idDonacion}-${Date.now()}`;
      return {
        preferenceId,
        initPoint: `${cleanBase}/donations?sandbox=1&donation_id=${input.idDonacion}&preference_id=${encodeURIComponent(preferenceId)}`,
        modoSimulacion: true,
      };
    }

    const body = {
      items: [
        {
          id: `donacion-${input.idDonacion}`,
          title: 'Donación — Gestor de Turnos para Juegos de Rol',
          description: `Aporte solidario de ${input.nickname}`,
          quantity: 1,
          currency_id: 'ARS',
          unit_price: Number(input.monto),
        },
      ],
      external_reference: String(input.idDonacion),
      back_urls: {
        success: `${cleanBase}/donations?mp_status=approved&donation_id=${input.idDonacion}`,
        failure: `${cleanBase}/donations?mp_status=failure&donation_id=${input.idDonacion}`,
        pending: `${cleanBase}/donations?mp_status=pending&donation_id=${input.idDonacion}`,
      },
      ...(cleanBase.startsWith('https://')
        ? {
            auto_return: 'approved',
            notification_url: `${cleanBase}/api/donaciones/webhook`,
          }
        : {}),
    };

    const response = await fetch(`${MERCADOPAGO_API_BASE}/checkout/preferences`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new HttpError(
        502,
        'No se pudo generar la preferencia de pago en Mercado Pago. Revisá la configuración de MERCADOPAGO_ACCESS_TOKEN.',
      );
    }

    const payload = (await response.json()) as RawPreferenceResponse;
    const initPoint =
      process.env.MERCADOPAGO_USE_SANDBOX === 'true'
        ? (payload.sandbox_init_point ?? payload.init_point)
        : (payload.init_point ?? payload.sandbox_init_point);

    if (!payload.id || !initPoint) {
      throw new HttpError(502, 'Mercado Pago devolvió una preferencia incompleta.');
    }

    return {
      preferenceId: payload.id,
      initPoint,
      modoSimulacion: false,
    };
  }

  async getPayment(paymentId: string): Promise<MercadoPagoPaymentInfo> {
    const token = this.accessToken;
    if (!token) {
      throw new HttpError(503, 'MERCADOPAGO_ACCESS_TOKEN no está configurado.');
    }

    const response = await fetch(
      `${MERCADOPAGO_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      throw new HttpError(502, 'No se pudo verificar el estado del pago en Mercado Pago.');
    }

    const payload = (await response.json()) as RawPaymentResponse;
    return {
      id: String(payload.id ?? paymentId),
      status: String(payload.status ?? 'unknown'),
      externalReference: payload.external_reference ?? null,
      transactionAmount: Number(payload.transaction_amount ?? 0),
    };
  }
}
