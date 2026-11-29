import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { BookingController } from "../controllers/booking.controller";
import { ensureAuthenticated } from "../middlewares/ensure-authenticated";

export const apiRouter = Router();
const authController = new AuthController();
const bookingController = new BookingController();

apiRouter.post("/auth/login", (req, res, next) =>
  authController.login(req, res, next)
);

apiRouter.get("/packages", (req, res, next) =>
  bookingController.listPackages(req, res, next)
);

apiRouter.post("/bookings", (req, res, next) =>
  bookingController.create(req, res, next)
);

apiRouter.get("/bookings/:id", (req, res, next) =>
  bookingController.getById(req, res, next)
);

apiRouter.post("/bookings/:id/simulate", ensureAuthenticated, (req, res, next) =>
  bookingController.simulate(req, res, next)
);