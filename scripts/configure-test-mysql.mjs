import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const containerId = process.argv[2];
const password = process.env.TEST_DB_ROOT_PASSWORD;
if (!containerId || !password) throw new Error("Disposable MySQL container ID and test root password are required.");
let configured = false;
for (let attempt = 1; attempt <= 10 && !configured; attempt++) {
  const result = spawnSync("docker", ["exec", "-e", `MYSQL_PWD=${password}`, "-i", containerId, "mysql", "-uroot"], {
    input: "SET GLOBAL log_bin_trust_function_creators = 1;\n",
    encoding: "utf8",
    windowsHide: true,
  });
  configured = result.status === 0;
  if (!configured && attempt < 10) await delay(1500);
}
if (!configured) throw new Error("Could not configure rollback trigger verification in disposable MySQL.");
