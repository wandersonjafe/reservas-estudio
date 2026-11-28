import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
} from "typeorm";
import { Booking } from "./Booking";

@Entity("photo_packages")
export class PhotoPackage {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column("varchar", { unique: true })
  slug: string;

  @Column("varchar")
  name: string;

  @Column("text")
  description: string;

  @Column("int", { name: "duration_mins" })
  durationMins: number;

  @Column("int", { name: "photos_count" })
  photosCount: number;

  @Column("int", { name: "price_in_cents" })
  priceInCents: number;

  @CreateDateColumn({ name: "created_at" })
  createdAt: Date;

  @OneToMany(() => Booking, (booking) => booking.package)
  bookings: Booking[];
}