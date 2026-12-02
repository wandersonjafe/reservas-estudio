import { PaymentMethod, PaymentStatus } from "../entities/Booking";
import {
  CreateGatewayPaymentInput,
  GatewayPaymentResult,
  PaymentGateway,
  PaymentGatewayError,
} from "./payment-gateway.service";

const MP_API_URL = "https://api.mercadopago.com";

interface MercadoPagoPayment {
  id?: string;
  status?: string;
  status_detail?: string;
  payment_method?: {
    id?: string;
    type?: string;
    ticket_url?: string;
    qr_code?: string;
  };
}

interface MercadoPagoOrder {
  id?: string;
  status?: string;
  status_detail?: string;
  transactions?: { payments?: MercadoPagoPayment[] };
  message?: string;
  errors?: { code?: string; message?: string }[];
}

export class MercadoPagoGatewayService implements PaymentGateway {
  readonly providerName = "mercadopago";

  private readonly accessToken: string;

  constructor() {
    this.accessToken = process.env.MP_ACCESS_TOKEN || "";
  }

  private mapStatus(rawStatus?: string): PaymentStatus {
    switch ((rawStatus || "pending").toLowerCase()) {
      case "processed":
      case "approved":
      case "accredited":
      case "paid":
        return "PAID";
      case "failed":
      case "rejected":
        return "FAILED";
      case "expired":
        return "EXPIRED";
      case "canceled":
      case "cancelled":
        return "CANCELED";
      default:
        return "PENDING";
    }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    if (!this.accessToken) {
      throw new PaymentGatewayError(
        "Credenciais do Mercado Pago não configuradas no servidor.",
        500
      );
    }

    let response: Response;
    try {
      response = await fetch(`${MP_API_URL}${path}`, {
        ...init,
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.accessToken}`,
          ...(init?.headers || {}),
        },
      });
    } catch {
      throw new PaymentGatewayError(
        "Não foi possível conectar ao Mercado Pago.",
        503
      );
    }

    const data = (await response.json().catch(() => ({}))) as MercadoPagoOrder;

    if (!response.ok) {
      const detail =
        data.errors?.[0]?.message ||
        data.message ||
        "Falha na resposta do Mercado Pago.";
      const statusCode =
        response.status === 401 ||
        response.status === 403 ||
        response.status >= 500
          ? 502
          : 400;
      throw new PaymentGatewayError(detail, statusCode, response.status);
    }

    return data as T;
  }

  private toResult(
    order: MercadoPagoOrder,
    fallbackId: string
  ): GatewayPaymentResult {
    const payment = order.transactions?.payments?.[0];
    const rawStatus = payment?.status || order.status || "pending";

    return {
      externalPaymentId: order.id || fallbackId,
      status: this.mapStatus(rawStatus),
      paymentUrl: payment?.payment_method?.ticket_url || null,
      pixCopyPaste: payment?.payment_method?.qr_code || null,
      rawStatus,
    };
  }

  async createPayment(
    input: CreateGatewayPaymentInput
  ): Promise<GatewayPaymentResult> {
    if (!Number.isFinite(input.amountInCents) || input.amountInCents <= 0) {
      throw new PaymentGatewayError("O valor da cobrança deve ser positivo.", 400);
    }

    if (input.paymentMethod !== "PIX") {
      throw new PaymentGatewayError(
        "No momento, apenas pagamento via PIX está disponível.",
        400
      );
    }

    const amount = (input.amountInCents / 100).toFixed(2);
    const [firstName, ...lastNameParts] = input.customerName.trim().split(/\s+/);

    const order = await this.request<MercadoPagoOrder>("/v1/orders", {
      method: "POST",
      headers: { "X-Idempotency-Key": `booking-${input.reference}` },
      body: JSON.stringify({
        type: "online",
        external_reference: input.reference,
        total_amount: amount,
        payer: {
          email: input.customerEmail,
          // No ambiente de teste, "APRO" simula um pagamento aprovado.
          first_name: process.env.MP_TEST_PAYER_FIRST_NAME || firstName,
          ...(lastNameParts.length > 0
            ? { last_name: lastNameParts.join(" ") }
            : {}),
        },
        transactions: {
          payments: [
            {
              amount,
              payment_method: { id: "pix", type: "bank_transfer" },
            },
          ],
        },
      }),
    });

    if (!order.id) {
      throw new PaymentGatewayError(
        "O Mercado Pago não retornou um identificador para a ordem.",
        502
      );
    }

    return this.toResult(order, order.id);
  }

  async getPayment(
    externalPaymentId: string,
    _method: PaymentMethod
  ): Promise<GatewayPaymentResult> {
    const order = await this.request<MercadoPagoOrder>(
      `/v1/orders/${encodeURIComponent(externalPaymentId)}`,
      { method: "GET" }
    );
    return this.toResult(order, externalPaymentId);
  }
}