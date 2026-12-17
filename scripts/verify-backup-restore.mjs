import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";

const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
const containers = [`expensesplitter-restore-source-${suffix}`, `expensesplitter-restore-target-${suffix}`];
const rootPasswords = containers.map(() => randomBytes(32).toString("hex"));
const database = `restore_drill_${suffix}`;
const marker = randomBytes(16).toString("hex");

function docker(args, { input, env = process.env, encoding = "utf8" } = {}) {
  const result = spawnSync("docker", args, { input, env, encoding, maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Docker command failed (${result.status}): ${result.stderr || "no diagnostic output"}`);
  return result.stdout;
}

function start(container, password) {
  docker(["run", "--detach", "--name", container, "--network", "none", "--tmpfs", "/var/lib/mysql:rw,size=512m", "--env", `MYSQL_ROOT_PASSWORD=${password}`, "--env", `MYSQL_DATABASE=${database}`, "mysql:8.4"]);
}

function mysql(container, password, sql) {
  return docker(["exec", "--env", `MYSQL_PWD=${password}`, container, "mysql", "--user=root", "--batch", "--skip-column-names", "--execute", sql]);
}

function verifyTls(container) {
  const status = docker(["exec", container, "sh", "-c", 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql --ssl-mode=VERIFY_CA --ssl-ca=/var/lib/mysql/ca.pem --host=127.0.0.1 --user=root --batch --skip-column-names --execute="SHOW STATUS"']);
  const cipher = status.split(/\r?\n/).find((line) => line.startsWith("Ssl_cipher\t"))?.split("\t")[1];
  if (!cipher) throw new Error("Disposable MySQL CA-verified TLS connection did not negotiate a cipher.");
}

function waitForMysql(container, password) {
  const deadline = Date.now() + 120_000;
  let lastError;
  while (Date.now() < deadline) {
    try { mysql(container, password, "SELECT 1"); return; }
    catch (error) { lastError = error; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500); }
  }
  throw lastError || new Error("Disposable MySQL did not become ready.");
}

try {
  for (let i = 0; i < containers.length; i++) { start(containers[i], rootPasswords[i]); waitForMysql(containers[i], rootPasswords[i]); }
  verifyTls(containers[0]);
  mysql(containers[0], rootPasswords[0], `CREATE TABLE ${database}.drill_marker (id INT PRIMARY KEY, marker CHAR(32) NOT NULL); INSERT INTO ${database}.drill_marker VALUES (1, '${marker}');`);
  const dump = docker(["exec", "--env", `MYSQL_PWD=${rootPasswords[0]}`, containers[0], "mysqldump", "--single-transaction", "--databases", database], { encoding: "buffer" });
  if (!dump.length || !dump.toString("utf8").includes("drill_marker")) throw new Error("Backup output did not contain the marker table.");
  docker(["exec", "--interactive", "--env", `MYSQL_PWD=${rootPasswords[1]}`, containers[1], "mysql", "--user=root"], { input: dump, encoding: "buffer" });
  const restored = mysql(containers[1], rootPasswords[1], `SELECT marker FROM ${database}.drill_marker WHERE id = 1` ).trim();
  if (restored !== marker) throw new Error("Restored marker did not match the source data.");
  const tables = mysql(containers[1], rootPasswords[1], `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${database}' AND table_name='drill_marker'`).trim();
  if (tables !== "1") throw new Error("Restored schema verification failed.");
  process.stdout.write("Disposable isolated MySQL CA-verified TLS connection and backup/restore verified: restored schema and marker row matched.\n");
} finally {
  for (const container of containers) {
    const removed = spawnSync("docker", ["rm", "--force", container], { encoding: "utf8", windowsHide: true });
    if (removed.status !== 0 && !String(removed.stderr).includes("No such container")) process.stderr.write(`Could not remove disposable container ${container}.\n`);
  }
  rootPasswords.fill("");
}
