export interface PhotoPackage {
  id: string;
  slug?: string;
  name: string;
  description: string;
  priceInCents: number;
  durationMins: number;
  photosCount: number;
}

export type PaymentMethod = "PIX" | "CARD" | "BOLETO";

export type SimulationAction = "approve" | "decline" | "cancel" | "expire";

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