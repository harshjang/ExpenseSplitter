import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import pool from "../config/database.js";
import { env } from "../config/env.js";

const failure = (status, code, message) => Object.assign(new Error(message), { status, code });
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("ExpenseSplitter login timing placeholder", 12);
export const normalizeEmail = (email) => typeof email === "string" ? email.trim().toLowerCase() : "";

export async function register(input = {}) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = normalizeEmail(input.email);
  const password = input.password;
  if (name.length < 1 || name.length > 100) throw failure(400, "INVALID_NAME", "Name must contain 1 to 100 characters");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw failure(400, "INVALID_EMAIL", "Enter a valid email address");
  if (typeof password !== "string" || Buffer.byteLength(password, "utf8") < 10 || Buffer.byteLength(password, "utf8") > 72) throw failure(400, "INVALID_PASSWORD", "Password must be 10 to 72 bytes");
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const [result] = await pool.execute("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)", [name, email, passwordHash]);
    return issueSession({ id: result.insertId, name, email });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw failure(409, "ACCOUNT_EXISTS", "An account with this email already exists");
    throw error;
  }
}

export async function login(input = {}) {
  const email = normalizeEmail(input.email);
  const password = input.password;
  if (!email || typeof password !== "string") throw failure(400, "INVALID_INPUT", "Email and password are required");
  const [rows] = await pool.execute("SELECT id, name, email, password_hash FROM users WHERE email = ?", [email]);
  const user = rows[0];
  const matches = await bcrypt.compare(password, user?.password_hash || DUMMY_PASSWORD_HASH);
  if (!user || !matches) throw failure(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  return issueSession({ id: user.id, name: user.name, email: user.email });
}

function issueSession(user) {
  const token = jwt.sign({ sub: String(user.id) }, env.jwtSecret, { algorithm: "HS256", expiresIn: "1h", issuer: "expensesplitter", audience: "expensesplitter-api" });
  return { user, accessToken: token, tokenType: "Bearer", expiresIn: 3600 };
}
