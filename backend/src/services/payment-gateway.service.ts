import { PaymentMethod, PaymentStatus } from "../entities/Booking";

export interface CreateGatewayPaymentInput {
  amountInCents: number;
  description: string;
  customerName: string;
  customerEmail: string;
  reference: string;
  paymentMethod: PaymentMethod;
}

export interface GatewayPaymentResult {
  externalPaymentId: string;
  status: PaymentStatus;
  paymentUrl: string | null;
  pixCopyPaste: string | null;
  rawStatus: string;
}

export class PaymentGatewayError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 502,
    public readonly gatewayStatus?: number
  ) {
    super(message);
    this.name = "PaymentGatewayError";
  }
}

interface PagsmileApiResponse {
  id?: string | number;
  trade_no?: string;
  status?: string;
  pay_url?: string;
  qr_code?: string;
  pix_code?: string;
  message?: string;
  msg?: string;
}

export class PagsmileGatewayService {
  private readonly baseUrl: string;
  private readonly appId: string;
  private readonly secretKey: string;
  private readonly useMock: boolean;

  constructor() {
    const isProd = process.env.NODE_ENV === "production";
    const defaultUrl = isProd
      ? "https://api.transfersmile.com"
      : "https://sandbox.transfersmile.com";

    this.baseUrl = (process.env.PAYMENT_GATEWAY_URL || defaultUrl).replace(
      /\/+$/,
      ""
    );
    this.appId = process.env.PAYMENT_GATEWAY_APP_ID || "";
    this.secretKey = process.env.PAYMENT_GATEWAY_SECRET_KEY || "";
    this.useMock =
      process.env.PAYMENT_GATEWAY_MOCK === "true" ||
      !this.appId ||
      !this.secretKey;
  }

  private mapStatus(rawStatus?: string): PaymentStatus {
    const normalized = (rawStatus || "pending").toLowerCase();

    switch (normalized) {
      case "success":
      case "paid":
      case "approved":
      case "completed":
        return "PAID";
      case "failed":
      case "declined":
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
    if (!this.appId || !this.secretKey) {
      throw new PaymentGatewayError(
        "Credenciais da Pagsmile não configuradas no servidor.",
        500
      );
    }

    const basicAuth = Buffer.from(`${this.appId}:${this.secretKey}`).toString(
      "base64"
    );

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${basicAuth}`,
          ...(init?.headers || {}),
        },
      });
    } catch {
      throw new PaymentGatewayError(
        "Não foi possível conectar ao ambiente da Pagsmile.",
        503
      );
    }

    const data = (await response.json().catch(() => ({}))) as PagsmileApiResponse;

    if (!response.ok) {
      throw new PaymentGatewayError(
        data.message || data.msg || "Falha na resposta da Pagsmile.",
        response.status === 401 ? 502 : response.status,
        response.status
      );
    }

    return data as T;
  }

  async createPayment(
    input: CreateGatewayPaymentInput
  ): Promise<GatewayPaymentResult> {
    if (!Number.isFinite(input.amountInCents) || input.amountInCents <= 0) {
      throw new PaymentGatewayError("O valor da cobrança deve ser positivo.", 400);
    }

    if (this.useMock) {
      const mockId = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      return {
        externalPaymentId: mockId,
        status: "PENDING",
        paymentUrl: `${this.baseUrl}/checkout/${mockId}`,
        pixCopyPaste:
          input.paymentMethod === "PIX"
            ? `00020126580014br.gov.bcb.pix0136${mockId}5204000053039865802BR5915RESERVAS ESTUDIO6009SAO PAULO62070503***6304ABCD`
            : null,
        rawStatus: "pending",
      };
    }

    const amountInReais = (input.amountInCents / 100).toFixed(2);
    const data = await this.request<PagsmileApiResponse>("/trade/create", {
      method: "POST",
      body: JSON.stringify({
        app_id: this.appId,
        out_trade_no: input.reference,
        order_currency: "BRL",
        order_amount: amountInReais,
        subject: input.description,
        content: input.description,
        method: input.paymentMethod,
        buyer: {
          name: input.customerName,
          email: input.customerEmail,
        },
      }),
    });

    const externalId = String(data.trade_no ?? data.id ?? "");
    if (!externalId) {
      throw new PaymentGatewayError(
        "A Pagsmile não retornou um identificador para a transação.",
        502
      );
    }

    return {
      externalPaymentId: externalId,
      status: this.mapStatus(data.status),
      paymentUrl: data.pay_url || null,
      pixCopyPaste: data.qr_code || data.pix_code || null,
      rawStatus: data.status || "pending",
    };
  }

  async getPayment(
    externalPaymentId: string,
    _method: PaymentMethod
  ): Promise<GatewayPaymentResult> {
    if (this.useMock) {
      return {
        externalPaymentId,
        status: "PENDING",
        paymentUrl: `${this.baseUrl}/checkout/${externalPaymentId}`,
        pixCopyPaste: null,
        rawStatus: "pending",
      };
    }

    const data = await this.request<PagsmileApiResponse>(
      `/trade/query?app_id=${encodeURIComponent(
        this.appId
      )}&trade_no=${encodeURIComponent(externalPaymentId)}`,
      { method: "GET" }
    );

    return {
      externalPaymentId: String(data.trade_no ?? data.id ?? externalPaymentId),
      status: this.mapStatus(data.status),
      paymentUrl: data.pay_url || null,
      pixCopyPaste: data.qr_code || data.pix_code || null,
      rawStatus: data.status || "pending",
    };
  }

  async simulateAction(
    externalPaymentId: string,
    _method: PaymentMethod,
    action: "approve" | "decline" | "cancel" | "expire"
  ): Promise<GatewayPaymentResult> {
    const statusMap: Record<typeof action, PaymentStatus> = {
      approve: "PAID",
      decline: "FAILED",
      cancel: "CANCELED",
      expire: "EXPIRED",
    };

    return {
      externalPaymentId,
      status: statusMap[action],
      paymentUrl: `${this.baseUrl}/checkout/${externalPaymentId}`,
      pixCopyPaste: null,
      rawStatus: action,
    };
  }
}