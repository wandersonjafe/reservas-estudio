import "reflect-metadata";
import path from "path";
import dotenv from "dotenv";
import { DataSource } from "typeorm";

dotenv.config({ path: path.resolve(__dirname, "../../.env"), override: true });

export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  username: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres_dev_password",
  database: process.env.DB_NAME || "reservas_estudio",
  synchronize: process.env.NODE_ENV !== "production",
  logging: false,
  entities: ["src/entities/**/*.ts"],
  migrations: ["src/migrations/**/*.ts"],
});