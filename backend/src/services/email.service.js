const developmentOutbox = [];

export async function sendPasswordResetEmail({ email, resetUrl, expiresMinutes = 30 }) {
  if (process.env.NODE_ENV === "production") {
    if (!process.env.SMTP_URL || !process.env.PASSWORD_RESET_BASE_URL) {
      throw Object.assign(new Error("Production password recovery email is not configured"), { status: 503, code: "EMAIL_NOT_CONFIGURED" });
    }
    // Keep production closed until an explicitly configured transport is implemented.
    throw Object.assign(new Error("Configured production email transport is not available in this build"), { status: 503, code: "EMAIL_TRANSPORT_UNAVAILABLE" });
  }
  developmentOutbox.push({ to: email, subject: "Reset your ExpenseSplitter password", text: `Use this one-time link within ${expiresMinutes} minutes: ${resetUrl}` });
}

export function readDevelopmentOutbox() {
  if (process.env.NODE_ENV === "production") throw new Error("Development outbox is unavailable in production");
  return developmentOutbox.map((message) => ({ ...message }));
}

export function clearDevelopmentOutbox() {
  if (process.env.NODE_ENV === "production") throw new Error("Development outbox is unavailable in production");
  developmentOutbox.length = 0;
}
