import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { PhotoPackage } from "./PhotoPackage";

export type PaymentMethod = "PIX" | "CREDIT_CARD" | "BOLETO";
export type PaymentStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "EXPIRED"
  | "CANCELED";

@Entity("bookings")
export class Booking {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column("uuid", { name: "package_id" })
  packageId: string;

  @ManyToOne(() => PhotoPackage, (pkg) => pkg.bookings, {
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "package_id" })
  package: PhotoPackage;

  @Column("varchar", { name: "customer_name" })
  customerName: string;

  @Column("varchar", { name: "customer_email" })
  customerEmail: string;

  @Column("varchar", { name: "customer_document" })
  customerDocument: string;

  @Column("timestamptz", { name: "session_date" })
  sessionDate: Date;

  @Column("text", { name: "location_notes", nullable: true })
  locationNotes: string | null;

  @Column("int", { name: "amount_in_cents" })
  amountInCents: number;

  @Column("varchar", { name: "payment_method", length: 20 })
  paymentMethod: PaymentMethod;

  @Column("varchar", { length: 20, default: "PENDING" })
  status: PaymentStatus;

  @Column("varchar", { name: "gateway_provider", length: 40 })
  gatewayProvider: string;

  @Column("varchar", { name: "external_payment_id", nullable: true })
  externalPaymentId: string | null;

  @Column("text", { name: "payment_url", nullable: true })
  paymentUrl: string | null;

  @Column("text", { name: "pix_copy_paste", nullable: true })
  pixCopyPaste: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt: Date;
}