import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../../frontend/public/manifest.webmanifest", import.meta.url), "utf8"));
const serviceWorker = await readFile(new URL("../../frontend/public/service-worker.js", import.meta.url), "utf8");

test("installable manifest declares identity, standalone display and scalable app icons", () => {
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  assert.deepEqual(manifest.icons.map(({ sizes }) => sizes), ["192x192", "512x512"]);
  assert.ok(manifest.icons.every(({ type, purpose }) => type === "image/svg+xml" && purpose));
});

test("service worker only caches explicit static GET assets and bypasses private APIs", () => {
  assert.match(serviceWorker, /request\.method !== "GET"/);
  assert.match(serviceWorker, /url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(serviceWorker, /if \(!STATIC_ASSETS\.includes\(url\.pathname\)\) return/);
  assert.doesNotMatch(serviceWorker, /\/api\/.*cache\.put|cache\.put\(.*\/api\//s);
  assert.doesNotMatch(serviceWorker, /POST|offlineQueue/i);
});
