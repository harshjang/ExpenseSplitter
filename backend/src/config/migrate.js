import "dotenv/config";
import mysql from "mysql2/promise";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./env.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(here, "../../database/migrations");
const connection = await mysql.createConnection({
  host: env.dbHost,
  port: env.dbPort,
  database: env.dbName,
  user: env.dbUser,
  password: env.dbPassword,
  multipleStatements: true,
});

try {
  await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`);

  const files = (await readdir(migrationsDirectory)).filter((file) => /^\d+_[a-z0-9_-]+\.sql$/i.test(file)).sort();
  for (const file of files) {
    const version = file.replace(/\.sql$/i, "");
    const [rows] = await connection.execute("SELECT version FROM schema_migrations WHERE version = ?", [version]);
    if (rows.length) {
      console.log(`Skipping applied migration ${version}`);
      continue;
    }

    console.log(`Applying migration ${version}`);
    try {
      await connection.query(await readFile(path.join(migrationsDirectory, file), "utf8"));
      await connection.execute("INSERT INTO schema_migrations (version) VALUES (?)", [version]);
      console.log(`Applied migration ${version}`);
    } catch (error) {
      // MySQL DDL commits implicitly. Do not claim rollback or mark partial DDL as applied.
      console.error(`Migration ${version} failed; MySQL may have committed some DDL. Inspect the schema before retrying.`, error.message);
      process.exitCode = 1;
      break;
    }
  }
} catch (error) {
  console.error("Migration runner failed:", error.message);
  process.exitCode = 1;
} finally {
  await connection.end();
}
