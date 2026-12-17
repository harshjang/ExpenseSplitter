import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";
import { env } from "./env.js";

const serverPublicKey = process.env.DB_SERVER_PUBLIC_KEY
  ? readFileSync(process.env.DB_SERVER_PUBLIC_KEY)
  : undefined;
const ssl = env.dbSslCa ? { ca: readFileSync(env.dbSslCa), rejectUnauthorized: true } : undefined;
if (serverPublicKey && ssl) throw new Error("Configure either MySQL TLS CA verification or a server public key, not both");

const pool = mysql.createPool({
  host: env.dbHost,
  port: env.dbPort,
  database: env.dbName,
  user: env.dbUser,
  password: env.dbPassword,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  decimalNumbers: false,
  ...(serverPublicKey ? { serverPublicKey } : {}),
  ...(ssl ? { ssl } : {}),
});

export default pool;
