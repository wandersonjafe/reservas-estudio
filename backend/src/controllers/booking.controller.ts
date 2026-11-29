import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { AppDataSource } from "../config/data-source";
import { Booking } from "../entities/Booking";
import { PhotoPackage } from "../entities/PhotoPackage";
import {
  bookingIdParamSchema,
  createBookingSchema,
} from "../schemas/booking.schema";
import { PagsmileGatewayService } from "../services/payment-gateway.service";

const simulateActionSchema = z.object({
  action: z.enum(["approve", "decline", "cancel", "expire"]),
});

const listBookingsQuerySchema = z.object({
  status: z
    .enum(["PENDING", "PAID", "CANCELLED", "EXPIRED", "FAILED"])
    .optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato YYYY-MM-DD.")
    .optional(),
});

export class BookingController {
  private readonly gateway = new PagsmileGatewayService();

  async listPackages(_req: Request, res: Response, next: NextFunction) {
    try {
      const repo = AppDataSource.getRepository(PhotoPackage);
      const packages = await repo.find({
        order: { priceInCents: "ASC" },
      });
      res.status(200).json(packages);
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createBookingSchema.parse(req.body);

      const packageRepo = AppDataSource.getRepository(PhotoPackage);
      const bookingRepo = AppDataSource.getRepository(Booking);

      const selectedPackage = await packageRepo.findOne({
        where: { id: parsed.packageId },
      });

      if (!selectedPackage) {
        res.status(404).json({ message: "Pacote de ensaio não encontrado." });
        return;
      }

      const booking = bookingRepo.create({
        packageId: selectedPackage.id,
        customerName: parsed.customer.name,
        customerEmail: parsed.customer.email,
        customerDocument: parsed.customer.document,
        sessionDate: parsed.sessionDate,
        locationNotes: parsed.locationNotes ?? null,
        amountInCents: selectedPackage.priceInCents,
        paymentMethod: parsed.paymentMethod,
        status: "PENDING",
        gatewayProvider: process.env.PAYMENT_GATEWAY_PROVIDER || "juntosefaz",
      });

      const savedBooking = await bookingRepo.save(booking);

      const gatewayResult = await this.gateway.createPayment({
        amountInCents: selectedPackage.priceInCents,
        description: `Reserva ${selectedPackage.name} - ${parsed.customer.name}`,
        customerName: parsed.customer.name,
        customerEmail: parsed.customer.email,
        reference: savedBooking.id,
        paymentMethod: parsed.paymentMethod,
      });

      savedBooking.externalPaymentId = gatewayResult.externalPaymentId;
      savedBooking.status = gatewayResult.status;
      savedBooking.paymentUrl = gatewayResult.paymentUrl;
      savedBooking.pixCopyPaste = gatewayResult.pixCopyPaste;

      const updatedBooking = await bookingRepo.save(savedBooking);

      res.status(201).json(updatedBooking);
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = bookingIdParamSchema.parse(req.params);
      const bookingRepo = AppDataSource.getRepository(Booking);

      const booking = await bookingRepo.findOne({
        where: { id },
        relations: { package: true },
      });

      if (!booking) {
        res.status(404).json({ message: "Reserva não encontrada." });
        return;
      }

      if (
        booking.externalPaymentId &&
        booking.status === "PENDING" &&
        req.query.sync === "true"
      ) {
        const synced = await this.gateway.getPayment(
          booking.externalPaymentId,
          booking.paymentMethod
        );
        booking.status = synced.status;
        if (synced.pixCopyPaste) {
          booking.pixCopyPaste = synced.pixCopyPaste;
        }
        if (synced.paymentUrl) {
          booking.paymentUrl = synced.paymentUrl;
        }
        await bookingRepo.save(booking);
      }

      res.status(200).json(booking);
    } catch (error) {
      next(error);
    }
  }

  async simulate(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = bookingIdParamSchema.parse(req.params);
      const { action } = simulateActionSchema.parse(req.body);

      const bookingRepo = AppDataSource.getRepository(Booking);
      const booking = await bookingRepo.findOne({ where: { id } });

      if (!booking) {
        res.status(404).json({ message: "Reserva não encontrada." });
        return;
      }

      if (!booking.externalPaymentId) {
        res.status(400).json({
          message:
            "Esta reserva ainda não possui pagamento vinculado no gateway.",
        });
        return;
      }

      const result = await this.gateway.simulateAction(
        booking.externalPaymentId,
        booking.paymentMethod,
        action
      );

      booking.status = result.status;
      const updated = await bookingRepo.save(booking);

      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { status, date } = listBookingsQuerySchema.parse(req.query);
      const bookingRepo = AppDataSource.getRepository(Booking);

      const qb = bookingRepo
        .createQueryBuilder("booking")
        .leftJoinAndSelect("booking.package", "package")
        .orderBy("booking.sessionDate", "ASC");

      if (status) {
        qb.andWhere("booking.status = :status", { status });
      }

      if (date) {
        const startOfDay = new Date(`${date}T00:00:00.000Z`);
        const endOfDay = new Date(`${date}T23:59:59.999Z`);
        qb.andWhere("booking.sessionDate BETWEEN :startOfDay AND :endOfDay", {
          startOfDay,
          endOfDay,
        });
      }

      const bookings = await qb.getMany();
      res.status(200).json(bookings);
    } catch (error) {
      next(error);
    }
  }
}