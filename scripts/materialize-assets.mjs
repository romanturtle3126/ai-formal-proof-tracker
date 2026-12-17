#!/usr/bin/env node
/*
 * Materialize binary web assets from UTF-8 base64 payloads.
 *
 * The GitHub connector snapshot used for this project can only carry valid
 * UTF-8 text (<= 2000 files, <= 16 MiB).  Binary files therefore live in the
 * repository ONLY as wrapped base64 text under binary-assets/, each pinned by
 * size + SHA-256 in binary-assets/manifest.json.  This script is the single
 * materialization step: dependency-free Node, no network, deterministic.
 * It is run by `npm run build`, which local development, the Pages workflow,
 * and the Android workflow all use before serving / uploading / syncing www/.
 *
 * To change a binary asset: replace the shipped file, run
 *   node scripts/encode-binary-assets.mjs
 * and commit the regenerated .b64 payload + manifest together with any code
 * change.  Never commit the decoded binaries (they are .gitignore'd).
 */
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(root, "binary-assets", "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

if (manifest.format !== 1 || !Array.isArray(manifest.files) || manifest.files.length === 0) {
  throw new Error("binary-assets/manifest.json: unexpected format");
}

let total = 0;
for (const entry of manifest.files) {
  const { payload, output, bytes, sha256 } = entry;
  for (const rel of [payload, output]) {
    if (typeof rel !== "string" || rel.startsWith("/") || rel.split("/").includes("..")) {
      throw new Error(`manifest: unsafe path ${JSON.stringify(rel)}`);
    }
  }
  const payloadPath = join(root, payload);
  if (!existsSync(payloadPath)) throw new Error(`missing payload: ${payload}`);
  const text = readFileSync(payloadPath, "utf8");
  if (!/^[A-Za-z0-9+/=\s]+$/.test(text)) throw new Error(`${payload}: not base64 text`);
  let buf = Buffer.from(text.replace(/\s+/g, ""), "base64");
  // Round-trip check: the payload must be canonical base64 for these bytes.
  if (buf.toString("base64") !== text.replace(/\s+/g, "")) {
    throw new Error(`${payload}: non-canonical base64`);
  }
  if (entry.encoding === "gzip-base64") buf = gunzipSync(buf);
  else if (entry.encoding && entry.encoding !== "base64") throw new Error(`${payload}: unknown encoding ${entry.encoding}`);
  if (buf.length !== bytes) throw new Error(`${output}: size ${buf.length} != manifest ${bytes}`);
  const digest = createHash("sha256").update(buf).digest("hex");
  if (digest !== sha256) throw new Error(`${output}: sha256 ${digest} != manifest ${sha256}`);
  const outPath = join(root, output);
  if (!outPath.startsWith(root + sep)) throw new Error(`manifest: output escapes root: ${output}`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buf);
  total += buf.length;
  console.log(`materialized ${output} (${bytes} bytes, sha256 ${sha256.slice(0, 12)}…)`);
}
console.log(`materialize-assets: ${manifest.files.length} binary assets, ${total} bytes, all hashes verified`);
