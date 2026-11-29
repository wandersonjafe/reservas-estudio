import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

interface AuthTokenPayload {
  sub?: string;
  email?: string;
  role?: string;
}

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token || null;
}

export function ensureAuthenticated(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const token = extractBearerToken(req.header("authorization"));
  if (!token) {
    return res.status(401).json({ message: "Token de autenticação ausente." });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return next(new Error("JWT_SECRET não configurado no ambiente."));
  }

  try {
    const decoded = jwt.verify(token, secret) as AuthTokenPayload;
    req.user = {
      id: decoded.sub ?? "admin",
      email: decoded.email,
      role: decoded.role ?? "ADMIN",
    };
    return next();
  } catch {
    return res.status(401).json({ message: "Token inválido ou expirado." });
  }
}