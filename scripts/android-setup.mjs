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
 *   5. in-app updater bridge           MainActivity JavascriptInterface,
 *                                      REQUEST_INSTALL_PACKAGES and the
 *                                      FileProvider cache path (v3.2)
 *   6. npx cap sync android            copies www/ and the plugins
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

// 5. In-app updater (v3.2): the release APK is published as a GitHub
//    Release asset by CI, and the app offers it in Settings. The native
//    half is a small JavascriptInterface injected here, into the
//    generated project — MainActivity, the manifest permission and the
//    FileProvider cache path are patched idempotently, never committed.
const UMARK = "// tracker: in-app updater bridge";
const mainActivityPath = join(root, "android", "app", "src", "main", "java", "io", "github", "aiformaltracker", "MainActivity.java");
let ma = readFileSync(mainActivityPath, "utf8");
if (!ma.includes(UMARK)) {
  ma = `package io.github.aiformaltracker;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends BridgeActivity {
    ${UMARK}
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView wv = getBridge().getWebView();
        if (wv != null) wv.addJavascriptInterface(new TrackerUpdate(), "TrackerUpdate");
    }

    private void notifyUpdate(String state) {
        runOnUiThread(() -> {
            WebView wv = getBridge().getWebView();
            if (wv != null) wv.evaluateJavascript(
                "window.__TRACKER_UPDATE_EVENT__&&window.__TRACKER_UPDATE_EVENT__('" + state + "')", null);
        });
    }

    public class TrackerUpdate {
        // Repaint both system bars (and any exposed window area) with the
        // app's current theme surface, with icon contrast to match.
        // Framework classes only, fully qualified: nothing new to import.
        @JavascriptInterface
        public void setBars(String hex, boolean lightBars) {
            runOnUiThread(() -> {
                try {
                    int c = android.graphics.Color.parseColor(hex);
                    android.view.Window w = getWindow();
                    w.setStatusBarColor(c);
                    w.setNavigationBarColor(c);
                    w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(c));
                    int vis = w.getDecorView().getSystemUiVisibility();
                    int flags = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                            | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    w.getDecorView().setSystemUiVisibility(lightBars ? (vis | flags) : (vis & ~flags));
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void installFromUrl(String url) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getPackageManager().canRequestPackageInstalls()) {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                notifyUpdate("need-permission");
                return;
            }
            new Thread(() -> {
                try {
                    File out = new File(getCacheDir(), "update.apk");
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.connect();
                    if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                    try (InputStream in = c.getInputStream();
                         FileOutputStream fos = new FileOutputStream(out)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) fos.write(buf, 0, n);
                    }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this,
                            getPackageName() + ".fileprovider", out);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    notifyUpdate("started");
                    startActivity(i);
                } catch (Exception e) {
                    notifyUpdate("failed");
                }
            }).start();
        }
    }
}
`;
  writeFileSync(mainActivityPath, ma);
  console.log("MainActivity: TrackerUpdate bridge injected");
}
const manifestPath = join(root, "android", "app", "src", "main", "AndroidManifest.xml");
let mf = readFileSync(manifestPath, "utf8");
if (!mf.includes("REQUEST_INSTALL_PACKAGES")) {
  mf = mf.replace(/(<uses-permission[^>]*INTERNET[^>]*>)/,
    `$1\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />`);
  writeFileSync(manifestPath, mf);
  console.log("AndroidManifest: REQUEST_INSTALL_PACKAGES added");
}
// 5b. System bars (v3.2.1): the Capacitor template sets no status-bar,
//     navigation-bar or window-background colours, so Android paints
//     the top and bottom system bands with its own default grey
//     (Android 15's enforced contrast scrim) instead of the app's
//     surface colour. Paint them in the generated styles: the app's
//     dark surface by default, contrast enforcement off, and let the
//     web layer repaint both bars on theme changes through the
//     TrackerUpdate.setBars bridge (see MainActivity above).
const stylesPath = join(root, "android", "app", "src", "main", "res", "values", "styles.xml");
let st = readFileSync(stylesPath, "utf8");
if (!st.includes("tracker: system bar colours")) {
  const barItems = `
        <!-- tracker: system bar colours -->
        <item name="android:statusBarColor">#12141B</item>
        <item name="android:navigationBarColor">#12141B</item>
        <item name="android:enforceStatusBarContrast">false</item>
        <item name="android:enforceNavigationBarContrast">false</item>`;
  st = st.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, `$1${barItems}
        <item name="android:windowBackground">#12141B</item>`);
  st = st.replace(/(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)/, `$1${barItems}`);
  writeFileSync(stylesPath, st);
  console.log("styles.xml: system bars painted with the app surface colour, contrast scrim off");
}
const filePathsPath = join(root, "android", "app", "src", "main", "res", "xml", "file_paths.xml");
if (existsSync(filePathsPath)) {
  let fp = readFileSync(filePathsPath, "utf8");
  if (!fp.includes("cache-path")) {
    fp = fp.replace("</paths>", '    <cache-path name="update_cache" path="." />\n</paths>');
    writeFileSync(filePathsPath, fp);
    console.log("file_paths.xml: cache-path added for the downloaded update APK");
  }
} else {
  console.error("Missing res/xml/file_paths.xml in the generated project: the updater's FileProvider has no paths file.");
  process.exit(1);
}

// 6. Copy web assets and plugins
run("npx cap sync android");
