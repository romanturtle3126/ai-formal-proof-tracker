# Handoff log for the Muse: v1.1.1 → v2.0.0 (Phases 1–3)

**For:** the Muse that maintains this app from here on.
**From:** Claude, which built Phases 1–3 of `docs/MUSE_BRIEF.md` on December 18, 2026.
**Branch:** `claude/magical-cori-lqahq5` (no pull request yet; the owner decides when to merge).
**Read with:** `docs/MUSE_BRIEF.md` (the direction), `README.md` (build and data rules), `data/SCHEMA.md` and `scripts/validate.mjs` (the data contract). Where this log and those files disagree, those files win.

This is the one cumulative record of the work. It replaces reading the individual commits.

---

## 1. Status at a glance

| Phase | Version | Commit | State |
| --- | --- | --- | --- |
| 1 · Feels like an app | 1.2.0 | `1599d48` (+ `00b5066`) | Built and tested in a browser and as an APK build. **Not yet tested on a real phone.** |
| 2 · Reads for people | 1.3.0 | `14a1ffb` | Built and tested. **Explainers not yet reviewed by the owner.** |
| 3 · Learn and share | 2.0.0 | the commit that adds this file | Built and tested in a browser and as an APK build. **Not yet tested on a real phone.** |

**The two release gates from the brief are still open.** Do not tag or publish a release until both are done:

1. **Real-phone test** (brief §11): back gesture, rotation, dark and light mode, airplane mode (offline), the share sheet, notifications, splash and status bar.
2. **Owner review of the explainers**: each one fact-checked against sources and its `reviewed_by` set (see §6.2). Until then every explainer shows "Explainer · draft", which is correct.

What was verified here:

- `npm run build` passes, with the validator clean.
- The Chromium play-test (`scripts/playtest-graph-c.mjs`) passes on phone 390×844, desktop 1440×900 and phone 412×915. See §8 for the counts.
- Gradle builds the debug APK. The signed release APK and AAB were built with a throwaway keystore and verified with `apksigner`.

---

## 2. What the app is now

### Tabs

Five tabs. They show as a bottom bar on phones and as a left navigation rail on screens wider than 840 px. The internal route keys did not change.

| Tab (UI) | Route key | What it shows |
| --- | --- | --- |
| Explore | `map` | The clustered map. Under it: a plain tagline, a "Start here" row (primer, the 4 claims, the collection) and "About this map", which collapses the snapshot and count wording. Tapping a node opens a preview sheet. On the first visit, a three-step map tour runs. |
| Latest | `updates` | Plain dated cards, newest first, each with one sentence and a link. Followed results come first. A "Changed since your last visit" card appears when a followed result's checks changed in a new data release. |
| Results | `claims` | The claims list, the collection and the 380-family catalogue list with filters and search. |
| Learn | `learn` | The primer, the glossary, the three checks, and 17 discipline guides. |
| Labs | `labs` | Labs and checkers. The catalogue counts, the Sutherland summary and the lab's history headings sit inside "Catalogue details". |

### Other screens

- Settings opens from the gear icon. It holds:
  - theme: System, Dark or Light;
  - reading level: Simple or Student;
  - version and data date;
  - an offline note;
  - "Reset saved view".
- Glossary: `#/glossary`.
- Primer: `#/primer`, or `#/primer/1` to `#/primer/5` to open at a given card.
- Discipline guide: `#/discipline/<slug>`.
- Every result page has a hash route, so deep links and reloads work.

### Result page template (brief §7)

Claim, family and collection pages all follow this order:

1. App bar: back, follow star, share.
2. Title and headline. The headline comes from the explainer when one exists.
3. **Where it stands**: three separate chips (Formal, Statement, Peer review). Under them is one sentence generated from the states. Nobody writes that sentence by hand.
4. **Why it matters**: the explainer, labelled "Explainer · draft". A family without its own explainer shows its discipline's intro and a "More soon" note.
5. **The statement**. In Student mode it comes before "Why it matters", and adds "View Lean code" and the Lean peek.
6. The hero image, then **Related**: discipline, parent family, human-readable proof.
7. **Details**, collapsed by default and remembered. It holds the full audit record: everything the v1.1.1 page showed, including the original wording such as "Lean doc listed", catalogue numbers, "lab's wording, not a tracker verdict", stage bars, timelines, trust base, checker records, manuscripts, challenges, "What is missing" and sources.

### Android

Android uses the Material 3 look, with light and dark themes that also drive the status bar. It also has:

- **Back handling.** Back closes the tour, then the sheet, then the preview, then pops history. At a tab root it goes to Explore, and from there it exits.
- **Splash screen and icon.** A splash screen and an adaptive ζ icon.
- **Haptics.**
- **Saved state.** Saved state is mirrored to Preferences.
- **Share sheet.** Share uses the Filesystem and Share plugins.
- **Notifications.** Local notifications for followed results.

---

## 3. Rules that must not break

These are from the brief and the README, and they still hold.

- The three checks stay separate everywhere: chips, sentence and share card. There is no score, percentage, ranking or merged indicator anywhere.
- "Unverified" is shown as "not found yet" or "Waiting". It is never shown as "none exists". The generated sentences say "No … has been found yet."
- Classical automation is never called AI discovery (the ETP explainer says so explicitly). Formalizing a human proof is never called a new proof.
- "Has Lean code" is never a passed check. Its glossary entry and the Details wording ("Lean doc listed — not a pass") keep that clear.
- The words proved, solved and settled appear unqualified only when all three checks have passed. No result in the data meets that today.
- Explainers never state or imply a check result. The validator refuses status words in them (§6.2).
- No audit fact was deleted. Everything that left a main screen moved into Details.
- No OpenAI logo. Lab names are plain text.
- Fully offline:
  - KaTeX is bundled.
  - Icons are inline SVG paths from Material Symbols (Apache-2.0, `www/vendor/material-symbols/LICENSE`).
  - There are no fonts from the network, no CDN and no analytics.
  - The play-test asserts that no resource loads from another origin.
- No quizzes, points, streaks, badges or leaderboards. The primer and tour are read-only, and the play-test checks that the primer has no inputs.
- No PWA: no web manifest and no service worker. No iOS target.
- Internal data ids and status keys are unchanged. Only UI labels changed.
- The repository is text-only (README "Binary assets"). Binaries live as base64 under `binary-assets/`. Keystores are never committed.

---

## 4. Repository map: what changed and where

| Path | What it holds |
| --- | --- |
| `www/index.html` | Skeleton shell (fast first paint), meta description, Open Graph tags, inline pre-paint theme. Loads `js/boot.js`. |
| `www/js/boot.js` | Loads KaTeX, `config.js`, `icons.js`, `data.js` and `app.js` after the first frame, then `data-detail.js`. |
| `www/js/icons.js` | `window.ICON_PATHS`: 45 Material Symbols Rounded paths. To add one, see §6.6. |
| `www/js/config.js` | `version` (now `2.0.0`, kept equal to `package.json`). |
| `www/js/app.js` | The whole app (vanilla JS, no bundler). Sections, in order: native bridge and saved state; claims and stages; catalogue and map; family page; Latest, Results and Labs screens; collection and claim pages; **Learn block** (explainers, check chips, sheet, glossary underlining, primer, Learn screen, discipline guides, `DETAILS()` panel); **Phase 3 block** (follow, share card, Lean peek, tour); settings and theme; routes and history; render; click, keyboard and toggle handlers; QA hooks; start. |
| `www/css/app.css` | Theme tokens for dark and light, the Material 3 type scale, and components. Phase 2 and 3 styles are at the end, followed by the navigation rail media query. |
| `data/explainers.json` | **New.** 22 explainers: 3 OpenAI claims, ETP, the Alpöge collection, and 17 discipline intros. The 3 OpenAI claims also have `lean_peek` lines. |
| `data/glossary.json` | **New.** 65 terms. |
| `scripts/validate.mjs` | Adds `validateLearning()`, which checks explainers and the glossary (§6.2), and exempts the `code` key from the notation rule. |
| `scripts/build-data.mjs` | Splits the bundle into `www/data.js` (core, now including explainers and glossary) and `www/data-detail.js` (manuscripts and the challenge pool). |
| `scripts/android-setup.mjs` | **New.** Regenerates `android/`. It runs `cap add` if needed, generates the icon and splash from `android-resources/`, sets `versionCode` and `versionName` from `package.json`, patches in env-driven release signing, and runs `cap sync`. |
| `scripts/encode-binary-assets.mjs` | Now re-gzips `gzip-base64` entries. Without this, re-encoding corrupted the catalogue payload. |
| `scripts/playtest-graph-c.mjs` | Extended play-test (§8). |
| `binary-assets/android-resources/*.b64` | Icon and splash sources (navy ζ), decoded to `android-resources/` by `npm run build`. |
| `capacitor.config.json` | Splash, status bar and edge-to-edge settings. |
| `package.json` | Version 2.0.0. Capacitor plugins: App, Haptics, Preferences, SplashScreen, StatusBar, LocalNotifications, Share, Filesystem. Dev dependency: `@capacitor/assets`. |
| `.github/workflows/android.yml` | `npm ci`, `npm run build`, `android-setup`, debug APK. A signed release AAB and APK are built only when the 4 secrets exist (§5). |
| `.gitignore` | Ignores `android/`, `www/data-detail.js` and the decoded `android-resources/*.png`. |
| `docs/MUSE_BRIEF.md` | The direction (unchanged apart from a status note on §8). |
| `docs/MUSE_HANDOFF.md` | This file. |

---

## 5. How to build, test and release

Build and test the web app:

```sh
npm ci
npm run build                                   # materialize assets + validate + bundle data
python3 -m http.server 8000 --directory www     # browse at http://localhost:8000
CHROME=/path/to/chrome node scripts/playtest-graph-c.mjs   # must pass in full
```

Build Android, given the Android SDK, JDK 21 and ANDROID_HOME:

```sh
node scripts/android-setup.mjs
cd android && ./gradlew assembleDebug
```

**Signed release.** Add these GitHub secrets:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

With them in place, the "Build Android app" workflow also uploads a signed AAB and APK. To sign locally, export `ANDROID_KEYSTORE_PATH` plus the three password and alias variables, then run `./gradlew bundleRelease assembleRelease`. Keep the keystore safe: Play updates need the same key forever.

**Why `android/` is not committed.** Brief §8 asks for `android/` to be committed, but the text-only repository rule wins. Everything that makes the native project ours is reproducible from text, through the files listed in §4. Never hand-edit `android/`. Change `capacitor.config.json` or `scripts/android-setup.mjs` instead, so the change survives regeneration.

**Version bump checklist:**

1. Set `package.json` `version` (Android `versionCode` follows: 2.0.0 → 20000).
2. Set `www/js/config.js` `version`.
3. Run `npm install --package-lock-only`.
4. Add an `UPDATE_LOG.md` entry.

**Release checklist (brief §11):**

- Build is green.
- The play-test passes in full.
- The real-phone pass is done.
- An accessibility audit has been run (§9).
- Nothing loads from the network at runtime.
- An `UPDATE_LOG.md` entry exists.

---

## 6. Maintenance how-tos

### 6.1 A new data release (events, claims, catalogue)

Follow the existing README and `data/SCHEMA.md` rules. Events are the source of truth, and check states are derived from them, so the chips, the generated sentence, the share card and follow-change detection all update automatically. Then:

1. Run `npm run build`.
2. Open Latest. New claim events appear as cards on their own.
3. Anyone following a result whose check words changed gets the "Changed since your last visit" card, and on Android a local notification, the first time they open the new version. The comparison is against the words they last saw, stored in `followSig`.

### 6.2 Explainers (`data/explainers.json`)

Fields:

- `id` (kebab-case);
- `target {kind: claim|family|collection|discipline, id}`;
- `headline`;
- `why_it_matters[]`;
- `prerequisites[]` (course names);
- `glossary_terms[]` (glossary ids);
- `further_reading[] {label, url}` (https);
- `kind: "editorial"`;
- `written_at` (date);
- `reviewed_by` (null until the owner reviews);
- optional `lean_peek[] {code, note}`, for claims only.

A discipline id is the slug of the catalogue discipline name: lower-case, accents removed, non-alphanumerics replaced by `-`. For example, "Dynamical systems and ergodic theory" becomes `dynamical-systems-and-ergodic-theory`.

The validator refuses an explainer when:

- its target or a glossary term does not resolve;
- it is a second explainer for the same target;
- its headline or paragraphs contain status words: pass/passed, verify/verified, proved/proven, solved/solves, settle/settled, peer-reviewed, confirm/confirmed;
- it contains `%`, "score" or "rank", hype words or `!`;
- `lean_peek.code` is not a verbatim substring of the claim's pinned `statement_view.formal_text`;
- it contains plain-text or Unicode maths. Use `$...$` LaTeX: write `$abc$`, `$\pi$`, `$L$-function`.

The validator applies to the text as written. Write around status words even when they describe history. For example, "Hermite showed that $e$ is transcendental" rather than "proved".

**Owner review.** When the owner has fact-checked an explainer, set `"reviewed_by": "<name>"`. The "draft" label then disappears. These facts in the current drafts are general knowledge and need a check against sources:

- Riemann 1859 and the Clay prize list;
- Oesterlé and Masser 1985;
- Mochizuki 2012, and Scholze and Stix not accepting it;
- Hermite 1873 and Lindemann 1882;
- Schanuel "from the 1960s";
- Tao starting the ETP in 2024;
- Poincaré conjecture: the only Millennium problem resolved;
- Coq renamed Rocq in 2025;
- Gödel, and Turing and Church in the 1930s.

**Order for writing more** (brief §9.1): family explainers, most-viewed first. There are no analytics, so ask the owner which families matter. Every family without one shows its discipline intro and "More soon".

### 6.3 Glossary (`data/glossary.json`)

Fields:

- `id`, `term`, `short` (one line), `body`;
- optional `latex_example`;
- `see_also[]` (ids, must resolve);
- optional `aliases[]` (extra phrases to underline);
- optional `underline: false`, for common words such as proof, theorem, group, field, graph, kernel, manuscript, challenge and the three check names, so that screens are not covered in underlines;
- `kind: "editorial"`.

Underlining links only the first match of each term per screen, and only inside elements marked `data-gloss-scope`: explainers, headlines, statements, the lab's summary and primer text. Maths, links and buttons are skipped. The check chips and the three-checks rows open the entries `formal-check`, `statement-match` and `peer-review`. Keep those three ids.

### 6.4 Primer and tour text

Both live in `app.js`: `PRIMER` (5 cards) and `TOUR` (3 steps, each targeting a CSS selector). They are read-only by design. Never add a question or a "check your understanding" step.

### 6.5 Saved state (`localStorage["tracker.v2"]`, mirrored to Capacitor Preferences)

Keys:

- `theme`, `level`, `tab`;
- `gfilter`, `listFilter`;
- `details{}` (which expanders are open);
- `primerSeen`, `tourSeen`;
- `follow[]` (keys like `claim:<id>`, `family:<id>`, `collection:<id>`);
- `followSig{}`.

Settings → "Reset saved view" clears all of them. If you add a key, keep it optional and safe to lose.

### 6.6 Icons

Icons are Material Symbols Rounded, weight 400, from `@material-symbols/svg-400@0.51.0`. To add one:

1. Download the package: `npm pack @material-symbols/svg-400@0.51.0`.
2. Copy the single `d` path from `rounded/<name>.svg` into `window.ICON_PATHS` in `www/js/icons.js`.
3. Use it as `ic("name")`.

Never use emoji or text glyphs as icons.

### 6.7 The QA hooks the play-test relies on

`window.__TRACKER_QA__`:

- `state()` returns view, depth, hash, preview, sheet, tour, level, follow, followChanges, glossTerms and the map state.
- Other hooks: `nodes()`, `hubs()`, `search(q)`, `openFamily(id)`, `go(tab)`, `back()`, `share(kind, id)`, and `fakeOldSig(key)` (test only).

Keep these when refactoring, or update the play-test with them.

---

## 7. Phase-by-phase record

### Phase 1 (v1.2.0): feels like an app

- **Look.** Material 3 type tokens, an 80 dp navigation bar with pill indicator, 48 dp touch targets, ripples, and SVG icons replacing every text glyph (↗ ⚠ › ✓ ◐ ○ ⟳).
- **Themes.** Light and dark, following the system with a Settings override. The canvas palette and the status bar follow the theme too.
- **Navigation.** Hash routes and deep links, browser and Android back, and a remembered map zoom and pan. Shared-axis and fade-through transitions use View Transitions and are switched off under reduced motion.
- **Map preview.** A node tap opens a preview sheet ("Open" goes to the page).
- **Saved state.** Saved state persists, and so do Details expanders.
- **Fast start.** A skeleton shell and `boot.js`, with the data split into a core file and a detail file.
- **Android.**
  - Plugins: App, Haptics, Preferences, SplashScreen, StatusBar.
  - Icon and splash, generated from the base64 sources.
  - Edge-to-edge margins.
  - `versionCode` follows `package.json`.
  - CI builds the debug APK always, and the signed AAB and APK when secrets exist.
- **Web clean-ups.** Meta description, Open Graph tags, a single favicon.

### Phase 2 (v1.3.0): reads for people

- **Content files.** `explainers.json` and `glossary.json`, plus the validator rules in §6.2.
- **Tabs.** Five tabs, with Learn added. Labels: Explore, Latest, Results, Learn, Labs.
- **Result pages.** The result template (§2) on claim, family and collection pages.
- **Check explainers.** A check chip opens a bottom sheet with the definition and, on claims, "See the evidence", which opens the stage screen.
- **Glossary.** A sheet, once-per-screen underlining, and a searchable A–Z screen.
- **Primer.** "How AI proofs get checked": 5 swipe cards, shown once on first launch (never over a deep link) and kept in Learn.
- **Latest.** Rewritten as plain dated cards. The collection's own dated facts are included, and the secondary-source flag is marked "secondary reporting".
- **Labs.** The catalogue statistics moved into Labs → Catalogue details.
- **Explore.** A tagline and a "Start here" row. Snapshot wording moved into "About this map".
- **Labels (brief §5).**
  - "Lean doc listed" became "Has Lean code".
  - "Human proof" became "Human-readable proof".
  - On family pages, the eyebrow "OPENAI FAMILY n · … · CATALOGUE RECORD" became a discipline chip.
  - The original wording is kept in Details.
- **Settings.** Reading level: Simple or Student.

### Phase 3 (v2.0.0): learn and share (brief §10, items 3–8)

- **3. Map tour.** Three coach marks on the first visit to Explore: clusters, dot styles, filters and search. Skip, Back and Esc close it, and it is remembered.
- **4. Discipline pages.** `#/discipline/<slug>`: plain intro, the courses it builds on, explainer-backed results first, then the catalogue families (checked first, no ranking).
- **5. Reading level.** Student mode puts the statement above "Why it matters" and shows course chips. It also shows "View Lean code" on the main page and the Lean peek.
- **6. Follow.** A star on claims, families and the collection. Followed results lead Latest. When a new data release changes a followed result's checks, the app shows "Changed since your last visit" on start and, on Android, posts a local notification. Nothing is polled: the check runs when the app updates.
- **7. Share card.** A 1080×1350 PNG with title, lab, **all three checks** with their state words, the data date and the app name. It uses the Android share sheet (Filesystem + Share), Web Share with files where available, and otherwise a download.
- **8. Lean peek.** Student mode only. Verbatim lines from the pinned formal statement, each with a plain note. Notes are editorial, and the validator enforces that the code is verbatim.
- **§6 navigation rail.** Built for screens wider than 840 px.

---

## 8. Test coverage

`scripts/playtest-graph-c.mjs` drives real input (taps, drags, pinch, keys) in headless Chromium. It runs on phone 390×844, desktop 1440×900 and phone 412×915.

It covers everything from v1.1.1, plus:

- **First launch.** The primer shows 5 read-only cards with no inputs and the navigation hidden. Done lands on Explore. The tour runs its 3 steps and is remembered.
- **Navigation.** Five tabs in order. The back sequence (claim, then family, then claim, then map), with map zoom kept. The node preview sheet.
- **Page layout.** Three chips and a generated summary on claim, family and collection pages, and the summary never says "none exists". Details collapsed by default and remembered.
- **Glossary.** A check chip opens the glossary sheet, and Back closes the sheet before leaving the page. Underlined terms open their entries. Glossary search works.
- **Learn.** Learn shows 17 discipline guides and no quiz wording. The discipline guide page works.
- **Settings.** Theme switching.
- **Phase 3 features.** Follow toggle. Share card: a PNG with exactly Formal, Statement and Peer review. Student level: statement first, Lean peek, View Lean code, courses. Simple level hides the peek. A simulated older data release triggers "Changed since your last visit" and puts the followed result first in Latest.
- **Housekeeping.** No horizontal overflow, no external resources, no page errors. The fast-start shell has no blocking data script.

Results on December 18, 2026:

- Phase 1: 113/113.
- Phase 2: 151/151.
- Phase 3, including the navigation rail: **165/165**.

---

## 9. Not done, not verified, known issues

**Needs the owner or a real device:**

- The real-phone pass (§1). Also check how notifications behave on Android 13 and later: permission is requested the first time someone follows a result.
- Owner review of all 22 explainers (§6.2).
- The four `ANDROID_*` secrets for signed CI builds.

**Not done (left for the Muse):**

- **List and detail side by side on wide screens** (brief §6, Results and Latest). Only the navigation rail was built.
- **Lighthouse accessibility audit** (brief §11, target 90 or above). Not run here. Semantic roles, labels and focus styles were added, but run it before a release.
- **Family explainers.** None written yet; families fall back to their discipline intro.
- **Further reading** links exist only for the result explainers.
- **Fonts on the share card.** It uses the device's system font, Roboto on Android, because no font file is bundled. The text is plain, and KaTeX titles are flattened, for example $abc$ to "abc".

**Known nits:**

- When the map preview sheet opens, the map does not pan, so the tapped node can sit behind the sheet.
- The navigation bar keeps the tab you came from highlighted while you view a result opened from it. This is intentional, but worth knowing.
- On the map, the zoom percentage shown can differ slightly after you return to the map, because the canvas height is re-measured. The world scale is preserved exactly; the test checks the scale.

---

## 10. Where to start

1. Read §1 and §9.
2. Run the build and the play-test locally to confirm a green baseline.
3. Ask the owner to install the debug APK from the "Build Android app" workflow run and do the real-phone pass. Fix what they find.
4. Walk the owner through the explainers so they can review them, and set `reviewed_by`.
5. Then: list and detail on wide screens, the Lighthouse pass, and family explainers on request.
