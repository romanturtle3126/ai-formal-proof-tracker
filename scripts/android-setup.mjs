#!/usr/bin/env node
/*
 * Prepare the Capacitor Android project, the same way locally and in CI.
 *
 * android/ is NOT committed: it contains binary files (the Gradle wrapper
 * jar, launcher PNGs), and this repository is text-only (see README,
 * "Binary assets"). Everything that makes the Android build ours is applied
 * here, idempotently, on top of the standard Capacitor template:
 *
 *   1. npx cap add android            (only when android/ is missing)
 *   2. launcher icon + splash          from android-resources/*.png, which
 *                                      npm run build materializes from base64
 *   3. versionCode / versionName       from package.json (1.2.0 -> 10200)
 *   4. release signing                 from environment variables, never files
 *                                      in the repo: ANDROID_KEYSTORE_PATH,
 *                                      ANDROID_KEYSTORE_PASSWORD,
 *                                      ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
 *   5. npx cap sync android            copies www/ and the plugins
 *
 * Run after npm install and npm run build:  node scripts/android-setup.mjs
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd) => { console.log("$ " + cmd); execSync(cmd, { cwd: root, stdio: "inherit" }); };
const NAVY = "#0D1020";

for (const f of ["www/data.js", "www/data-detail.js", "android-resources/icon-only.png"]) {
  if (!existsSync(join(root, f))) { console.error(`Missing ${f}: run npm run build first.`); process.exit(1); }
}

// 1. Platform project
if (!existsSync(join(root, "android"))) run("npx cap add android");

// 2. Icon and splash (adaptive icon: navy background + ζ foreground)
run(`npx capacitor-assets generate --android --assetPath android-resources ` +
  `--iconBackgroundColor "${NAVY}" --iconBackgroundColorDark "${NAVY}" ` +
  `--splashBackgroundColor "${NAVY}" --splashBackgroundColorDark "${NAVY}"`);

// 3 + 4. Gradle: version from package.json, signing from the environment
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const [maj, min, pat] = pkg.version.split(".").map((n) => parseInt(n, 10) || 0);
const versionCode = maj * 10000 + min * 100 + pat;
const gradlePath = join(root, "android", "app", "build.gradle");
let g = readFileSync(gradlePath, "utf8");
g = g.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
     .replace(/versionName\s+"[^"]*"/, `versionName "${pkg.version}"`);
const MARK = "// tracker: release signing from environment";
if (!g.includes(MARK)) {
  g = g.replace(/(\n\s*buildTypes\s*\{)/, `
    ${MARK}
    signingConfigs {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }$1`);
  g = g.replace(/(buildTypes\s*\{\s*\n\s*release\s*\{)/,
    `$1\n            if (System.getenv("ANDROID_KEYSTORE_PATH")) { signingConfig signingConfigs.release }`);
}
writeFileSync(gradlePath, g);
console.log(`android/app/build.gradle: versionCode ${versionCode}, versionName ${pkg.version}, ` +
  `release signing ${process.env.ANDROID_KEYSTORE_PATH ? "ON (from environment)" : "off (no ANDROID_KEYSTORE_PATH)"}`);

// 5. Copy web assets and plugins
run("npx cap sync android");
