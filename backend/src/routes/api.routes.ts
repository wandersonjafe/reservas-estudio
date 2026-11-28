import { Router } from "express";
import { BookingController } from "../controllers/booking.controller";

export const apiRouter = Router();
const bookingController = new BookingController();

apiRouter.get("/packages", (req, res, next) => 
bookingController.listPackages(req, res, next));

apiRouter.post("/bookings", (req, res, next) =>
bookingController.create(req, res, next));

apiRouter.get("/bookings/:id", (req, res, next) =>
bookingController.getById(req, res, next));

apiRouter.post("/bookings/:id/simulate", (req, res, next) =>
bookingController.simulate(req, res, next));