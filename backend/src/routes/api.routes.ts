import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { BookingController } from "../controllers/booking.controller";
import { ensureAuthenticated } from "../middlewares/ensure-authenticated";

const router = Router();
const authController = new AuthController();
const bookingController = new BookingController();

router.post("/auth/login", (req, res, next) =>
  authController.login(req, res, next)
);

router.get("/packages", (req, res, next) =>
  bookingController.listPackages(req, res, next)
);

router.get("/bookings", ensureAuthenticated, (req, res, next) =>
  bookingController.list(req, res, next)
);

router.post("/bookings", (req, res, next) =>
  bookingController.create(req, res, next)
);

router.get("/bookings/:id", (req, res, next) =>
  bookingController.getById(req, res, next)
);

router.patch("/bookings/:id/schedule", ensureAuthenticated, (req, res, next) =>
  bookingController.updateSchedule(req, res, next)
);

export { router as apiRouter, router as apiRoutes };