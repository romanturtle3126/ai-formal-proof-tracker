# AI Formal Proof Tracker

A map of major mathematical results with a formal proof-assistant artifact
where AI materially produced or discovered the proof, classical automation
materially produced it, or AI formalized an existing human proof (Aaron,
2026-12-17). Roles are labelled honestly: classical automation is never AI
discovery, and formalizing a human proof is never a new proof. Three questions are
kept separate for every claim and never merged into a score or percentage:
did the **formal check** pass, does the **statement match** the named result,
and has there been human **peer review**? A formal pass alone does not settle
a named conjecture. A parallel **human proof** lane tracks expert outlines,
expositions, and independent human proofs — honestly "none found" today.

Web + Android (Capacitor), fully offline: no CDN, KaTeX and fonts are bundled,
and the last-good data date is shown in the app. All mathematics is LaTeX;
formal code is verbatim.

Current data: a labelled snapshot audited **December 17, 2026**. The map is
an Obsidian-style clustered graph (2D by default, 3D spin by toggle) with
**382 content nodes**: all **380 OpenAI catalogue families** (752 manuscripts,
17 disciplines), the Alpöge–Anonymous–Claude collection, and the Equational
Theories Project. Edges are discipline membership only — no inferred or
similarity edges. The three promoted OpenAI claims (Extended Riemann, $abc$,
Schanuel) live inside families 384, 383, and 382 respectively and are never
double-counted; Beal/Fermat is family 385 material, with any parent-node
treatment still an open editorial decision. 253 OpenAI families have a Lean
doc listed; "Lean listed" means an artifact exists, never that an independent
formal check passed, and the exact formalized-manuscript count is unknown.
Independent checker records (Sutherland, Rubinstein) cover only the families
they actually checked, with their caveats shown in the app. The Equational
Theories Project is classical automation (Lean generating set, full-graph
extension external to Lean, so formal partial), and the
Alpöge–Anonymous–Claude collection is one node: 41 published statements
individually, 62 further theorems listed / 60 standalone-checked, grouped and
never map pins. It is not labelled an Anthropic entry, because the primary
sources checked do not establish a lab role.

## Node identity

Node style A (Aaron, 2026-12-17): a claim-specific mathematical glyph or
simple drawing is the node centre, with a small lab badge. Only when no
mathematical symbol or simple drawing is possible does the node fall back to
the identity of the AI lab mainly making progress on the claim. Actual lab
logos only where the lab's terms/permission allow — OpenAI's brand guidelines
require permission, clear space, and standalone use, so OpenAI appears as
plain text, not its logo. `www/js/config.js` keeps a one-value switch to the
lab-dominant variant B for comparison; A is the default.

## Proof languages

Lean is what today's claims use, not a restriction. `proof_assistant` is a
free label: Coq/Rocq, Isabelle, Agda, HOL Light, Metamath, and others are
eligible when a primary formal artifact exists. See `data/SCHEMA.md`.

## Run

```sh
npm run build                 # THE build command: validate + build-data + materialize-assets
python3 -m http.server 8000 --directory www
node scripts/playtest-graph-c.mjs  # real-input Chromium play-test, phone + desktop (CHROME=/path/to/chrome if not found)
```

## Binary assets (text-only repository)

This repository is uploaded through a connector snapshot that can only carry
valid UTF-8 text (<= 2000 files, <= 16 MiB), so **no binary file is stored
directly**.  The binaries the app uses — images in `www/assets/`, the 20 KaTeX
`.woff2` fonts and (since v1.2.0) the Android icon/splash sources — live as wrapped base64 UTF-8 payloads under
`binary-assets/`, pinned by size + SHA-256 in `binary-assets/manifest.json`.
`npm run build` ends with `scripts/materialize-assets.mjs`, which decodes and
hash-verifies them into `www/` (the decoded files are `.gitignore`'d build
products).  The script is dependency-free Node: **no network and no npm
install are needed to materialize assets**, locally or in CI.  Both GitHub
workflows run `npm run build` before the Pages upload / Capacitor sync.

To change a binary asset: edit the shipped file, run
`node scripts/encode-binary-assets.mjs`, and commit the regenerated payload +
manifest.  Verified Dec 17, 2026: from a text-only tree, materialization
reproduces all 29 binaries byte-identical to the previously shipped files
(SHA-256 checked), and the full snapshot set is 67 files / 11,216,039 bytes,
every file valid UTF-8.

Since v1.2.0 the five Android launcher-icon and splash source images are also
stored this way (`binary-assets/android-resources/`, decoded to
`android-resources/`).

## Android (Material 3, Capacitor 7)

```sh
npm ci && npm run build
node scripts/android-setup.mjs      # cap add (if needed) + icon/splash + version + signing hook + cap sync
cd android && ./gradlew assembleDebug
```

- **`android/` is generated, not committed.** The text-only repository rule
  above wins over the Muse brief's "commit `android/`": everything that makes
  the native project ours is reproducible from text — `capacitor.config.json`
  (splash, status bar, edge-to-edge), the plugins in `package.json`
  (App, Haptics, Preferences, SplashScreen, StatusBar), the icon/splash
  sources, and `scripts/android-setup.mjs`, which also patches
  `android/app/build.gradle` so `versionCode`/`versionName` follow
  `package.json` (1.2.0 → 10200) and adds an env-driven release signing config.
- **Signed releases.** `.github/workflows/android.yml` always builds a debug
  APK; when the repository secrets `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`
  exist it also builds a signed release AAB + APK. Locally, export
  `ANDROID_KEYSTORE_PATH` plus the three passwords/alias and run
  `./gradlew bundleRelease assembleRelease`. Never commit a keystore.
- Package `io.github.aiformaltracker`. Permissions: INTERNET (WebView default; the app itself makes no network requests), VIBRATE (haptics) and the local-notification set (POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, WAKE_LOCK) for followed results.
- Plugins: App, Haptics, Preferences, SplashScreen, StatusBar, LocalNotifications, Share, Filesystem.

## Learning content (v2)

`data/explainers.json` (editorial "why it matters" text, never evidence; `reviewed_by` stays null until the owner reviews it) and `data/glossary.json` are validated by `scripts/validate.mjs` (targets resolve, no status words, scores or hype in explainers, LaTeX notation) and bundled into `www/data.js`. See `docs/MUSE_HANDOFF.md` for the full v2 record and maintenance how-tos.

## Data split (fast start)

`npm run build` writes `www/data.js` (core: claims, families, graph) and
`www/data-detail.js` (752 manuscripts + challenge pool). `index.html` paints a
skeleton; `js/boot.js` loads KaTeX, config, icons, core data and the app after
the first frame, then the detail file, and re-renders family pages and search
when it arrives (`window.__TRACKER_DETAIL_READY__`).

Promoted-claim heroes are real manuscript first pages with the abstract
showing (openai/math, Apache-2.0); the collection and ETP keep computed
schematics, labelled as such. Checkers (Andrew Sutherland, Michael
Rubinstein) are shown separately from the lab; contributors/leads are listed
only when a primary source names them (today: not named).

## Visual picks (Aaron, 2026-12-17 02:00 ET)

1A muted colour; 2B real manuscript first-page heroes with abstract for the
three OpenAI claims (openai/math at d8a83e95f278, Apache-2.0 verified on the
repository; ETP and the collection keep computed schematics — arXiv rights
not verified as reusable, and no collection manuscript exists); 6A Andrew
Sutherland photo by Ken Richardson, CC BY-SA 4.0, Wikimedia Commons, cropped
under the same licence; 7aA research on / competition off / faint open
conjectures on (Goldbach, twin primes, Collatz — reference labels, status
checked 2026-12-17); 7bA deep in-app claim pages. Later the same day Aaron
chose the full catalogue over audited-pins-only, and graph C (2D clustered
hubs by default, 3D by toggle) over territory backgrounds.
