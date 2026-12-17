export function assertProductionSecurity({ nodeEnv, dbSslCa, authRateLimit }) {
  if (nodeEnv === "production" && !dbSslCa?.trim()) throw new Error("DB_SSL_CA is required in production to verify MySQL TLS");
  if (nodeEnv === "production" && authRateLimit > 10) throw new Error("AUTH_RATE_LIMIT cannot exceed 10 in production");
}
