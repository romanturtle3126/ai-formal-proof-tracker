#!/usr/bin/env node
/*
 * Regenerate binary-assets/ payloads + manifest.json from the shipped binary
 * files listed in the current manifest.  Run this after intentionally changing
 * any binary asset (image or KaTeX font); materialize-assets.mjs is the
 * consumer used by every build.  Dependency-free, no network.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(root, "binary-assets", "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

for (const entry of manifest.files) {
  const src = join(root, entry.output);
  if (!existsSync(src)) throw new Error(`missing shipped binary: ${entry.output}`);
  const buf = readFileSync(src);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  entry.bytes = buf.length;
  entry.sha256 = sha256;
  // gzip-base64 entries (the catalogue) are stored compressed: re-gzip them,
  // or materialize-assets would fail to gunzip a plain payload.
  const stored = entry.encoding === "gzip-base64" ? gzipSync(buf, { level: 9 }) : buf;
  const b64 = stored.toString("base64").replace(/.{1,76}/g, "$&\n");
  const payloadPath = join(root, entry.payload);
  mkdirSync(dirname(payloadPath), { recursive: true });
  writeFileSync(payloadPath, b64.endsWith("\n") ? b64 : b64 + "\n");
  console.log(`encoded ${entry.output} -> ${entry.payload} (${buf.length} bytes, sha256 ${sha256.slice(0, 12)}…)`);
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`encode-binary-assets: ${manifest.files.length} payloads; manifest updated`);
