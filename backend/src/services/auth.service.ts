import jwt from "jsonwebtoken";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export class AuthService {
  login(rawBody: unknown) {
    const { email, password } = loginSchema.parse(rawBody);

    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;
    const jwtSecret = process.env.JWT_SECRET;
    const expiresIn = (process.env.JWT_EXPIRES_IN || "8h") as jwt.SignOptions["expiresIn"];

    if (!adminEmail || !adminPassword || !jwtSecret) {
      throw new Error("Variáveis de autenticação não configuradas no ambiente.");
    }

    if (email.trim() !== adminEmail || password !== adminPassword) {
      return null;
    }

    const token = jwt.sign(
      { sub: "admin", email: adminEmail, role: "ADMIN" },
      jwtSecret,
      { expiresIn }
    );

    return { token };
  }
}