export interface PhotoPackage {
  id: string;
  slug?: string;
  name: string;
  description: string;
  priceInCents: number;
  durationMins: number;
  photosCount: number;
}

export type PaymentMethod = "PIX" | "CREDIT_CARD" | "BOLETO";

export type BookingStatusFilter =
  | "ALL"
  | "PENDING"
  | "PAID"
  | "CANCELED"
  | "EXPIRED"
  | "FAILED";

export interface Booking {
  id: string;
  packageId: string;
  customerName: string;
  customerEmail: string;
  customerDocument: string;
  sessionDate: string;
  locationNotes: string | null;
  amountInCents: number;
  paymentMethod: PaymentMethod;
  status: string;
  gatewayProvider: string;
  externalPaymentId: string | null;
  paymentUrl: string | null;
  pixCopyPaste: string | null;
  createdAt: string;
  updatedAt: string;
  package?: PhotoPackage;
}

export interface CreateBookingPayload {
  packageId: string;
  sessionDate: string;
  paymentMethod: PaymentMethod;
  locationNotes?: string;
  customer: {
    name: string;
    email: string;
    document: string;
  };
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
}