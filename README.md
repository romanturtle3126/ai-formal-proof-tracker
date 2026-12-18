# AI Formal Proof Tracker

An interactive map of major mathematical results for which a formal
proof-assistant artifact exists — where AI materially produced or
discovered the proof, classical automation materially produced it, or AI
formalized an existing human proof.

Roles are labelled honestly throughout: classical automation is never
presented as AI discovery, and formalizing a human proof is never
presented as a new proof.

**Live site:** https://romanturtle3126.github.io/ai-formal-proof-tracker/
**Android:** debug APK builds are produced by the GitHub Actions workflow
in `.github/workflows/android.yml` (package `io.github.aiformaltracker`).

## What it tracks

The map currently shows **382 content nodes**:

- All **380 families** from the OpenAI formalization catalogue (752
  manuscripts across 17 disciplines), imported from the `openai/math`
  repository (Apache-2.0).
- The **Alpöge–Anonymous–Claude collection**: 41 published statements
  tracked individually, with 62 further theorems listed (60
  standalone-checked) grouped as a single collection rather than separate
  map pins. Primary sources checked do not establish a lab role for this
  collection, so it is not labelled as any lab's entry.
- The **Equational Theories Project**, labelled as classical automation:
  its Lean generating set is formal, but the full-graph extension is
  external to Lean, so its formal status is partial.

Edges on the graph mean discipline membership only — no inferred or
similarity edges are drawn. Three promoted OpenAI claims (Extended
Riemann, $abc$, and Schanuel) live inside catalogue families 384, 383,
and 382 respectively and are never double-counted. Beal/Fermat material
(family 385) is held pending an editorial decision on how to present it.

Of the 380 OpenAI families, 253 have a Lean document listed. "Lean
listed" means only that an artifact exists — never that an independent
formal check passed — and the exact number of formalized manuscripts is
not currently known. Independent checker records (Andrew Sutherland,
Michael Rubinstein) cover only the families those checkers actually
examined, and their caveats are shown in the app.

## The four stages

Every claim is assessed on four separate tracks. They are never merged
into a single score or percentage, because a formal pass alone does not
settle a named conjecture.

1. **Formal check** — does the formal artifact (for example, a Lean file)
   actually compile and check?
2. **Statement match** — does the formalized statement say the same thing
   as the named mathematical result it is claimed to prove?
3. **Peer review** — has the result been through human peer review (a
   journal or equivalent record)?
4. **Human proof** — a parallel lane tracking expert outlines,
   expositions, and independent human proofs. Where none has been found,
   the tracker says so plainly.

In the app, each claim's stage bar shows these as milestones in words,
with the claim's current stage and how long it has been there; tapping a
stage shows the evidence behind it.

## Viewing and using the tracker

- **Web:** open the live site above. The map is a clustered graph — 2D
  clustered discipline hubs by default, with a 3D view one tap away.
  Search and filters (including a "Lean/formal" filter) help navigate the
  catalogue, and every claim has a deep page with its stages, evidence,
  and sources. The five tabs are **Explore** (the map), **Latest**,
  **Results**, **Learn** (a short primer, a glossary and discipline
  guides), and **Labs**. On wide screens the tabs become a side rail.
- **Result pages** lead with plain language: the three checks as separate
  chips with a one-line summary generated from the data, a "Why it
  matters" explainer (editorial, labelled, never evidence), then the
  precise statement. The full audit record — evidence timeline, checker
  records, caveats and sources — sits under **Details** on every page.
- **Android:** install the APK produced by the Android workflow. It is a
  Material 3 app built with Capacitor around the same web app: system
  back gesture, light and dark themes, follow a result (with a local
  notification when a new data release changes its checks), and a share
  card that always shows all three checks. Permissions: INTERNET (the
  WebView default; the app makes no network requests of its own),
  VIBRATE, and the local-notification set.
- The app works **fully offline**: there is no CDN dependency — KaTeX,
  fonts and icons are bundled — and the app displays the date of its
  data snapshot. There are no accounts, analytics, scores or quizzes.
  All mathematics is rendered in LaTeX; formal code is shown verbatim.

Current data is a labelled snapshot audited **December 17, 2026**. Most
catalogue families have no established public release date, so the
catalogue is presented as a snapshot rather than a scrubbable timeline;
promoted claims keep their own sourced event chronology.

## How the data is organized

All data lives as JSON under `data/`; the full field-by-field schema is
documented in [`data/SCHEMA.md`](data/SCHEMA.md). The main files are:

- `claims.json` — audited claims, each with its four stage states.
- `catalogue.json` — the imported catalogue snapshot (families,
  manuscripts, challenges), generated by `scripts/build-data.mjs`.
- `collections.json` — grouped collections (such as
  Alpöge–Anonymous–Claude) kept as one card, never split into map pins.
- `events.json` — one primary-source development per entry; events are
  the only thing that can change a claim's stage.
- `sources.json` — the registered primary sources behind every verdict.
- `explainers.json` — editorial "why it matters" text for results and
  disciplines. Never evidence: an explainer may not state a check result,
  and it shows as a draft until the project owner reviews it.
- `glossary.json` — plain-language definitions used by the Learn tab and
  the underlined terms in the app.
- `quarantine.json` / `rejected.json` — candidates awaiting editorial
  review, and rejected candidates with reasons. Quarantined items never
  appear on the map and never carry verdicts.

Node identity: each node's centre is a claim-specific mathematical glyph
or simple drawing, with a small lab badge. Only when no mathematical
symbol or simple drawing is possible does a node fall back to the
identity of the AI lab mainly making progress on the claim. Actual lab
logos are used only where the lab's terms permit; OpenAI's brand
guidelines require permission, clear space, and standalone use, so
OpenAI appears as plain text rather than a logo. A one-value switch in
`www/js/config.js` selects the lab-dominant node variant for comparison;
the glyph-first style is the default.

Proof assistants: Lean is what today's claims use, not a restriction.
`proof_assistant` is a free label — Coq/Rocq, Isabelle, Agda, HOL Light,
Metamath, and others are eligible whenever a primary formal artifact
exists.

Images: promoted-claim heroes are real manuscript first pages with the
abstract showing (`openai/math`, Apache-2.0); the collection and the
Equational Theories Project use computed schematics, labelled as such.
Checker portraits are used only where officially published or openly
licensed (Andrew Sutherland's photo is by Ken Richardson, CC BY-SA 4.0,
via Wikimedia Commons). Checkers are shown separately from labs, and
contributors are listed only when a primary source names them.

## How updates are validated

- **Primary sources only.** Only a primary development — the artifact
  itself, a checker record, a journal record — can create an event or
  change a stage. News and social coverage may point toward a primary
  source but never carry a verdict.
- **The four stages stay separate.** A Lean pass is never treated as
  settling statement match, peer review, or the human-proof lane.
- **Automated validation.** `npm run build` runs `scripts/validate.mjs`
  before building the app data. The validator refuses, among other
  things: verdicts attached to catalogue families, invented formalized
  counts, mappings without a basis, pending or quarantined candidates
  leaking into the shipped data, and explainers that state a check result
  or use scores, percentages or hype words.
- **Playtesting.** `scripts/playtest-graph-c.mjs` runs a real-input
  Chromium playtest of the shipped web app at phone and desktop sizes.

## Building and running locally

```sh
npm run build                 # validate + build-data + materialize-assets
python3 -m http.server 8000 --directory www
node scripts/playtest-graph-c.mjs  # real-input Chromium play-test, phone + desktop
```

`npm run build` writes `www/data.js` (everything the first screen needs)
and `www/data-detail.js` (manuscripts and the challenge pool, loaded
after the first paint).

### Android

```sh
npm ci && npm run build
node scripts/android-setup.mjs   # cap add (if needed), icon and splash, version, signing hook, cap sync
cd android && ./gradlew assembleDebug
```

The `android/` folder is generated, not committed: everything that makes
the native project this app's own — `capacitor.config.json`, the plugins
in `package.json`, the icon and splash sources, and
`scripts/android-setup.mjs` — is reproducible from text. The Android
`versionCode` and `versionName` follow `package.json`.

The "Build Android app" workflow always builds a debug APK. With the
repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` set, it also builds a
signed release AAB and APK. Never commit a keystore.

### Binary assets (text-only repository)

No binary file is stored directly in this repository. The binaries the
app uses — images in `www/assets/`, the 20 KaTeX `.woff2` fonts and the
Android icon and splash sources — are stored as wrapped base64 UTF-8 payloads under `binary-assets/`,
pinned by size and SHA-256 in `binary-assets/manifest.json`. `npm run
build` ends with `scripts/materialize-assets.mjs`, which decodes and
hash-verifies them into `www/` (the decoded files are `.gitignore`d
build products). The script is dependency-free Node: no network and no
npm install are needed to materialize assets, locally or in CI. Both
GitHub workflows run `npm run build` before the Pages upload / Capacitor
sync.

To change a binary asset: edit the shipped file, run
`node scripts/encode-binary-assets.mjs`, and commit the regenerated
payload and manifest. Materialization from a text-only tree reproduces
every binary byte-identical to the shipped files (SHA-256 checked).

## Changelog

See [`UPDATE_LOG.md`](UPDATE_LOG.md). Maintainers: the v2 direction is in
[`docs/MUSE_BRIEF.md`](docs/MUSE_BRIEF.md) and the full v2 build record and
maintenance guide is in [`docs/MUSE_HANDOFF.md`](docs/MUSE_HANDOFF.md).
