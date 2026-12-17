import { spawn } from "node:child_process";
import path from "node:path";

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
  if (signal) process.exitCode = 1;
  else process.exitCode = code ?? 1;
});
