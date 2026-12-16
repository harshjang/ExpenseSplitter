import "dotenv/config";
import mysql from "mysql2/promise";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);
const migrationsDirectory = path.resolve(
  currentDirectory,
  "../../database/migrations"
);

const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  multipleStatements: true,
});

try {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(100) PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const files = (await readdir(migrationsDirectory))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");

    const [existing] = await connection.execute(
      "SELECT version FROM schema_migrations WHERE version = ?",
      [version]
    );

    if (existing.length > 0) {
      console.log(`Skipping already applied migration: ${version}`);
      continue;
    }

    console.log(`Applying migration: ${version}`);

    const sql = await readFile(
      path.join(migrationsDirectory, file),
      "utf8"
    );

    await connection.query(sql);

    await connection.execute(
      "INSERT INTO schema_migrations (version) VALUES (?)",
      [version]
    );

    console.log(`Successfully applied: ${version}`);
  }

  console.log("Database migrations completed.");
} catch (error) {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await connection.end();
}
