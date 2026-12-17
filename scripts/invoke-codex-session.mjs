import { spawn } from "node:child_process";
import path from "node:path";
import { writeFile } from "node:fs/promises";

const [entrypoint, ...args] = process.argv.slice(2);
if (!entrypoint) {
  process.stderr.write("Codex CLI entrypoint is required\n");
  process.exit(2);
}

const javascriptEntry = /\.(?:mjs|cjs|js)$/i.test(path.extname(entrypoint));
const promptWasProvided = args.some((argument) => argument.startsWith("Read AGENTS.md") || argument.startsWith("Continue this repository"));
if (!promptWasProvided) process.stderr.write("Codex runner received no explicit prompt\n");
const child = spawn(javascriptEntry ? process.execPath : entrypoint, javascriptEntry ? [entrypoint, ...args] : args, { stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
child.once("error", (error) => {
  process.stderr.write(`Unable to start Codex: ${error.message}\n`);
  process.exitCode = 1;
});
child.once("exit", (code, signal) => {
  const exitFile = process.env.CODEX_SESSION_EXIT_FILE;
  if (exitFile) writeFile(exitFile, String(signal ? 1 : code ?? 1), "utf8").catch(() => {});
  if (signal) process.exitCode = 1;
  else process.exitCode = code ?? 1;
});
