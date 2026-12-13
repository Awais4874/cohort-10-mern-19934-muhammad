import dotenv from "dotenv";

dotenv.config();

const port = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a valid TCP port number.");

const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) throw new Error("MONGODB_URI is required. Configure it in backend/.env.");

const accessSecret = process.env.JWT_ACCESS_SECRET;
const refreshSecret = process.env.JWT_REFRESH_SECRET;
if (!accessSecret || accessSecret.length < 32) throw new Error("JWT_ACCESS_SECRET must contain at least 32 characters.");
if (!refreshSecret || refreshSecret.length < 32) throw new Error("JWT_REFRESH_SECRET must contain at least 32 characters.");
if (accessSecret === refreshSecret) throw new Error("JWT access and refresh secrets must be different.");

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  mongoUri,
  clientUrl: process.env.CLIENT_URL ?? "http://localhost:5173",
  logLevel: process.env.LOG_LEVEL ?? "info",
  jwt: {
    accessSecret,
    refreshSecret,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? "7d"
  }
} as const;
