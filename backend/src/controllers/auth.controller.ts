import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AuthService } from "../services/auth.service";

const authService = new AuthService();

export class AuthController {
  login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = authService.login(req.body);

      if (!result) {
        return res.status(401).json({ message: "Credenciais inválidas." });
      }

      return res.json(result);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Dados de login inválidos.", issues: error.issues });
      }
      return next(error);
    }
  }
}