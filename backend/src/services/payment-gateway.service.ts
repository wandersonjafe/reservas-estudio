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

export interface PaymentGateway {
  readonly providerName: string;
  createPayment(input: CreateGatewayPaymentInput): Promise<GatewayPaymentResult>;
  getPayment(
    externalPaymentId: string,
    method: PaymentMethod
  ): Promise<GatewayPaymentResult>;
}