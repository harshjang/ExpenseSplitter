import { assertProductionSecurity } from "./production-security.js";

const integer = (value, fallback, name, min, max) => {
  const parsed = Number(value ?? fallback);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return parsed;
};

const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const jwtSecret = required("JWT_SECRET");
if (Buffer.byteLength(jwtSecret, "utf8") < 32) throw new Error("JWT_SECRET must be at least 32 bytes");

const nodeEnv = process.env.NODE_ENV || "development";
if (!["development", "test", "production"].includes(nodeEnv)) {
  throw new Error("NODE_ENV must be development, test, or production");
}

const authRateLimit = integer(process.env.AUTH_RATE_LIMIT, 10, "AUTH_RATE_LIMIT", 1, 100);
assertProductionSecurity({ nodeEnv, dbSslCa: process.env.DB_SSL_CA, authRateLimit });

export const env = Object.freeze({
  nodeEnv,
  port: integer(process.env.PORT, 5000, "PORT", 1, 65535),
  dbHost: required("DB_HOST"),
  dbPort: integer(process.env.DB_PORT, 3307, "DB_PORT", 1, 65535),
  dbName: required("DB_NAME"),
  dbUser: required("DB_USER"),
  dbPassword: required("DB_PASSWORD"),
  dbSslCa: process.env.DB_SSL_CA?.trim() || "",
  authRateLimit,
  jwtSecret,
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  shutdownTimeoutMs: integer(process.env.SHUTDOWN_TIMEOUT_MS, 10000, "SHUTDOWN_TIMEOUT_MS", 1000, 60000),
});
