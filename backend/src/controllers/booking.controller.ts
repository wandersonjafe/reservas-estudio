import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { AppDataSource } from "../config/data-source";
import { Booking } from "../entities/Booking";
import { PhotoPackage } from "../entities/PhotoPackage";
import {
  bookingIdParamSchema,
  createBookingSchema,
} from "../schemas/booking.schema";
import {
  GatewayPaymentResult,
  PaymentGateway,
} from "../services/payment-gateway.service";
import { MercadoPagoGatewayService } from "../services/mercadopago-gateway.service";

const listBookingsQuerySchema = z.object({
  status: z
    .enum(["PENDING", "PAID", "CANCELED", "EXPIRED", "FAILED"])
    .optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato YYYY-MM-DD.")
    .optional(),
});

const updateScheduleSchema = z.object({
  sessionDate: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: "Data e horário inválidos.",
    })
    .transform((val) => new Date(val))
    .refine((date) => date > new Date(), {
      message: "A data do ensaio deve ser futura.",
    }),
});

export class BookingController {
  private readonly gateway: PaymentGateway = new MercadoPagoGatewayService();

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
        gatewayProvider: this.gateway.providerName,
      });

      const savedBooking = await bookingRepo.save(booking);

      let gatewayResult: GatewayPaymentResult;
      try {
        gatewayResult = await this.gateway.createPayment({
          amountInCents: selectedPackage.priceInCents,
          description: `Reserva ${selectedPackage.name} - ${parsed.customer.name}`,
          customerName: parsed.customer.name,
          customerEmail: parsed.customer.email,
          reference: savedBooking.id,
          paymentMethod: parsed.paymentMethod,
        });
      } catch (gatewayError) {
        savedBooking.status = "FAILED";
        await bookingRepo.save(savedBooking);
        throw gatewayError;
      }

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

      // Com ?sync=true, o status é reconsultado no Mercado Pago.
      // Reservas antigas, criadas na fase de mock, têm ID "mock_..." e não existem no gateway.
      const canSync =
        req.query.sync === "true" &&
        !!booking.externalPaymentId &&
        !booking.externalPaymentId.startsWith("mock_");

      if (canSync && booking.externalPaymentId) {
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

      // Rota pública: não expõe o documento (CPF/CNPJ) do cliente.
      res.status(200).json({ ...booking, customerDocument: undefined });
    } catch (error) {
      next(error);
    }
  }

  async updateSchedule(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = bookingIdParamSchema.parse(req.params);
      const { sessionDate } = updateScheduleSchema.parse(req.body);

      const bookingRepo = AppDataSource.getRepository(Booking);
      const booking = await bookingRepo.findOne({
        where: { id },
        relations: { package: true },
      });

      if (!booking) {
        res.status(404).json({ message: "Reserva não encontrada." });
        return;
      }

      booking.sessionDate = sessionDate;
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