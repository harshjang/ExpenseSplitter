import test from "node:test";
import assert from "node:assert/strict";
import { assertProductionSecurity } from "../src/config/production-security.js";

test("production requires verified MySQL TLS and retains the production auth limit", () => {
  assert.throws(() => assertProductionSecurity({ nodeEnv: "production", dbSslCa: "", authRateLimit: 10 }), /DB_SSL_CA is required/);
  assert.throws(() => assertProductionSecurity({ nodeEnv: "production", dbSslCa: "trusted-ca.pem", authRateLimit: 11 }), /cannot exceed 10/);
  assert.doesNotThrow(() => assertProductionSecurity({ nodeEnv: "production", dbSslCa: "trusted-ca.pem", authRateLimit: 10 }));
  assert.doesNotThrow(() => assertProductionSecurity({ nodeEnv: "test", dbSslCa: "", authRateLimit: 60 }));
});
