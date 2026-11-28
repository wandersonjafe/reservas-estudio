import "reflect-metadata";
import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import { ZodError } from "zod";
import { AppDataSource } from "./config/data-source";
import { seedPackages } from "./database/seed";
import { apiRouter } from "./routes/api.routes";
import { PaymentGatewayError } from "./services/payment-gateway.service";

const app = express();
const port = Number(process.env.PORT || 3333);

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api", apiRouter);

app.use(
  (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ZodError) {
      res.status(400).json({
        message: "Dados inválidos na requisição.",
        errors: error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
      return;
    }

    if (error instanceof PaymentGatewayError) {
      res.status(error.statusCode).json({
        message: error.message,
        gatewayStatus: error.gatewayStatus,
      });
      return;
    }

    console.error("Erro interno não tratado:", error);
    res.status(500).json({ message: "Erro interno do servidor." });
  }
);

async function bootstrap() {
  try {
    await AppDataSource.initialize();
    console.log("PostgreSQL conectado via TypeORM.");

    if (process.env.NODE_ENV !== "production") {
      await seedPackages();
    }

    app.listen(port, () => {
      console.log(`API rodando em http://localhost:${port}`);
    });
  } catch (err) {
    console.error("Falha ao inicializar a aplicação:", err);
    process.exit(1);
  }
}

bootstrap();