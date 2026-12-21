## 3.3.3 — 2026-12-21

- A full audit pass (every screen checked against the tracker's own records) found twelve discrepancies; all twelve are fixed here. The lab's own page no longer calls itself an "independent checker", and its events are labelled releases; author pages are labelled as authors. Search now finds Fermat under "FLT", the BSD claim under "386", "elliptic" and "zeta" reach the claims they name, and pool matches use word boundaries so "ETP" no longer surfaces an unrelated challenge. Family 385's page speaks in reader language, with no internal notes; an internal document reference came out of the abc record. Family-less claims are described as standalone in search. Latest shows the year on cards from a different year. Beal and Fermat no longer display a zeta-function plot as their figure — their pages use their formula banners until a real figure exists. Peer-review settlement lines carry the current checked-through date, and the graph node counts in the metadata are now computed from the graph itself at build time.

## 3.3.2 — 2026-12-21

- Search and cross-links synced for BSD. Searching "BSD" now finds the promoted Birch and Swinnerton-Dyer rank claim (claims can carry search aliases; ETP answers to "ETP" too). And the catalogue family it was confused with — family 002, the full BSD formula in Selmer coranks zero and one, a different and narrower result — now says so on its own page and links to the rank claim, instead of reading as a stale BSD page with nothing checked. No verdicts change.

## 3.3.1 — 2026-12-21

- Beal and Fermat's Last Theorem now stand as their own results beside the December 15 release family they came from (the owner's node decision of 2026-12-20, "Option B"). Beal has its own card and page, with its three checks recorded separately from Andrew Sutherland's checker page of 2026-12-15: the Lean proof passes his checks, the statement matches, and peer review is unverified — the written (paper) Beal proof is unreviewed and is a different proof from the Lean one, and the checks recorded here cover the Lean proof only. Fermat's Last Theorem also has its own card and page, marked quarantined: its Lean statement passes as Mathlib's own, but the result itself is deduced from the claimed Beal proof rather than proven independently, so its formal check is recorded as disputed and it is joined to Beal only by a dashed "deduced from" link in Explore. The catalogue family itself still carries no promoted claim and no family verdict. This publish went through the tracker's autonomous lane (gate-delegated, 2026-12-21) and its checks workflow now runs the playtest on every pull request; data and rendering changes only, no verdicts changed for any other result.

## 3.3.0 — 2026-12-21

- A new promoted claim: the Birch and Swinnerton-Dyer rank conjecture. OpenAI's December 19, 2026 release (family 386) claims weak BSD over $\mathbb{Q}$ — the rank part only — with a Lean formalization, and Andrew Sutherland's independent check is recorded event by event: the WeakBSD challenge passes all 8 of his checks (48 of 48 across the package's six challenges), the statement matches Formal Conjectures word for word (graded partial — a source-text match, with the definition-fidelity question left open), and no peer review was found. The entry states plainly what the claim does not cover: the leading coefficient, so the full BSD formula over $\mathbb{Q}$ remains open. The claim sits in the brain as its own node in Number theory; family 386 is outside the December 12 catalogue snapshot, so the catalogue counts are unchanged and nothing is double-counted. The three checks stay separate, as everywhere in the app.

## 3.2.1 — 2026-12-20

- The top and bottom system bands now match the app. The Android template set no colour for the status bar, the navigation bar or the window background, so Android painted those bands its own default grey (on recent Android, an enforced grey contrast scrim), disconnecting them from the app's dark surface at both edges of the screen. The generated styles now paint both bars and the window background with the app's surface colour and turn the grey contrast scrim off, and the app repaints both bars whenever the theme changes, so light theme gets light bands with dark icons. Nothing else changes. This is also the first update delivered by the in-app updater added in 3.2.0.

## 3.2.0 — 2026-12-20

- The app can now update itself. Every signed release build is also published as a GitHub Release, and Settings gains an App updates card: "Check for updates" asks GitHub for the latest release, and when one is newer the app offers it — on Latest as a small dismissible banner and in Settings. Tapping "Update now" downloads the new version inside the app and hands off to Android's standard install prompt. Nothing downloads or installs without that tap, checks are throttled to once a day unless asked, and the check is the app's only network use (the Settings page now says so). This version is the last one that needs a manual install; the updater exists only from 3.2.0 onward. The Android project gains one permission for this (REQUEST_INSTALL_PACKAGES, so Android can show the install prompt for the downloaded file) and a small native bridge injected by the project setup script; no other permissions, and no data or verdict changes.

## 3.1.1 — 2026-12-20

- Latest now shows one card per problem instead of one card per event. Each card is dated by the problem's most recent update, and a new update replaces the problem's older cards. The card's pills and tracker bars show the problem's current recorded state. The Following section dedupes the same way, and the filter chips show the problems whose most recent event concerns that check. The full event history is unchanged on each result's own page; nothing else changes.

## 3.1.0 — 2026-12-19

- The Explore brain is 3D. The same force-directed web — same nodes, edges, field colours, sizes and data as 3.0.0 — is now laid out and rendered in three dimensions, using the perspective construction the v1 3D view used (rotate about Y then X, divide by depth), drawn on the existing canvas with depth-sorted nodes, depth-faded edges and labels that shrink and dim with distance. No library was added.
- Dragging orbits the brain, with the spin direction corrected on device in v1.1.1 (the front follows the finger). Pinch or scroll zooms; two fingers drag to pan; the reset button returns to the home view. On an untouched Explore screen the brain rotates gently on its own; any touch, selection, filter or search stops it, and it never runs under reduced motion. Rendering pauses when the app is hidden or another tab is showing.
- Latest and Results cards now carry tracker bars: one slim segmented bar per check — Formal, Statement, Peer review, always separate, no percentages or scores. A segment fills only when the data records that step for that check (released, then the check's own recorded steps, from the event log and the result's recorded fields).
- Settings gains five controls, all saved on the device: haptics strength (Off / Light / Full), brain auto-rotate (Off / Slow / Fast), a Reduce motion switch (stops drift, rotation and pulses), node labels (Majors only / All), and explainer text size (Standard / Large). Defaults match 3.0.0 behaviour.
- Two figures the tracker computed itself now sit on result pages: |ζ(1/2 + it)| on the critical line with the first nine zeros marked (Extended Riemann page), and abc quality q = log c / log rad(abc) for seven well-known triples (abc page). The collection page carries a licensed portrait of Levent Alpöge (Marlene Ruf, Oberwolfach Photo Collection, CC BY-SA 2.0 DE, via Wikimedia Commons, unmodified, credited on the page and in the data). No licensed portrait of Michael Rubinstein was found on Wikimedia Commons, so his page stays without one.
- Lab logos, at the owner's direction: the OpenAI symbol (OpenAI's own 2025 mark, public domain via Wikimedia Commons, source and licence recorded in the data) now appears on the Labs card, the OpenAI lab page and its result cards and pages. Labs and projects with no published logo asset recorded — the Equational Theories Project and the Alpöge collection — keep their names in plain text; nothing was redrawn or scraped.
- Nothing else changes: the three checks stay separate, and data verdicts, explainers and the glossary are untouched.

## 3.0.0 — 2026-12-19

- Explore is now a force-directed web ("the brain"): the 382 catalogue results settle into a connected web, coloured by field, with discipline glow anchors. Edges are real relationships only — field membership from the source catalogue, the shared independent checker for families 381–385, and three sourced shared-method connections between the promoted OpenAI claims (data/connections.json). Results with a recorded change in the data's last 14 days pulse softly. The map header, subtitle, legend, "Start here" and "About this map" sections and the first-visit tour are removed; search floats over the web and the field filters are tappable colour chips.
- The three checks are shown as separate icon + name + short status word rows and pills everywhere (Passed / Partial / Not found). The repeated three-checks explanation sentences are removed from the app chrome; the full explanation stays in Learn. No combined verdict, score or ranking was added.
- Result pages and Latest cards lead with a per-field artwork banner whose mathematics is typeset with the bundled KaTeX; Labs shows computed counts (752 manuscripts, 380 families, 17 fields for the OpenAI catalogue; the collection's published counts; the Equational Theories Project's challenges, events and resources). The wide-screen two-pane layout from 2.0.1 is unchanged.
- Full-app mathematics scan: every expression in the UI and data was checked for plain-text notation. All 2,431 delimited expressions already parse in KaTeX; one plain-text approximation in the collection's audit notes ("exponents >=7") was rewritten as $\ge 7$ and is now typeset. Proof-assistant code remains verbatim.
- Data verdicts, explainers and the glossary are unchanged.

# Update log

## 2026-12-18 — v2.0.0: Phases 2 and 3 (built by Claude; full handoff in docs/MUSE_HANDOFF.md)

- **v1.3.0, Phase 2.** Explainers (22, all "Explainer · draft" until owner
  review) and a 65-term glossary, both validated. Five tabs: Explore, Latest,
  Results, Learn, Labs. Result template: three separate check chips plus a
  generated sentence, Why it matters, the statement, Related, and Details
  holding the whole audit record. Glossary sheet and underlining. Read-only
  primer. Latest as dated cards. Catalogue statistics moved to Labs, inside
  Details. Label renames, with the original wording kept in Details.
- **v2.0.0, Phase 3.** Map tour, discipline guides, reading level
  (Simple or Student) with Lean peek, follow with "changed since your last
  visit" and Android local notifications, a share card showing all three
  checks, and a navigation rail on wide screens.
- No data, count, verdict or audit fact changed. Validator clean.
  Play-test 165/165. The v2.0.0 debug APK builds.
- **Gates still open:** real-phone test, owner review of the explainers,
  and the signing secrets. See `docs/MUSE_HANDOFF.md` §1 and §9.

## 2026-12-18 — v1.2.0: Phase 1 native shell (built by Claude; handoff to Muse)

Phase 1 of `docs/MUSE_BRIEF.md` §8. No data, count, verdict or audit fact
changed; the validator is clean and the three checks stay separate.

**Done**
- Material 3 look: type-scale tokens, 80dp navigation bar with pill
  indicator, 48dp touch targets, ripples, Material Symbols Rounded icons as
  inline SVG (`www/js/icons.js`, Apache-2.0, bundled — no font, no CDN)
  replacing every text glyph (↗ ⚠ › ✓ ◐ ○ ⟳).
- Light + dark theme (follows the system; Settings → Theme overrides),
  including the map canvas palette and the Android status bar.
- Real navigation: hash routes (`#/map`, `#/family/<id>`, `#/claim/<id>`, …),
  deep links, browser back, and the Android back gesture (closes the map
  preview first, then pops history, then returns to Map, then exits).
  Map zoom/pan survive a round trip. Shared-axis / fade-through transitions
  via View Transitions, off under reduced motion.
- Map node tap now opens a **preview bottom sheet** (title, chips, lab's
  words, "Open"), instead of jumping straight to the family page.
- Remembers last tab, map filter, theme and which Details expanders are
  open (localStorage, mirrored to Capacitor Preferences on Android).
- Settings screen (theme, version, data dates, offline note, reset).
- Fast start: skeleton shell + `js/boot.js`; data split into core
  `data.js` and lazy `data-detail.js`.
- Android: App/Haptics/Preferences/SplashScreen/StatusBar plugins, navy ζ
  launcher icon (adaptive) and splash (light + dark), edge-to-edge margins,
  `versionCode` from `package.json`, signed release AAB/APK in CI from
  secrets. Verified here: debug APK, signed release APK (apksigner) and AAB
  all build.
- Web clean-ups: meta description, Open Graph tags, single favicon.
- Play-test updated (preview sheet, back stack, Details persistence, theme
  switch, fast-start shell): **113/113 pass** on phone 390×844, desktop
  1440×900 and 412×915.

**Deviation from the brief:** `android/` is *not* committed (text-only repo
rule); it is regenerated by `scripts/android-setup.mjs`. See README.

**Not yet verified — needs a real Android phone:** back gesture feel,
rotation, status-bar/edge-to-edge insets on gesture-nav and 3-button
phones, splash timing, haptics, offline cold start. Release signing in CI
needs the four `ANDROID_*` secrets added in GitHub.

**For the Muse, next:** the Phase 1 real-phone pass above, then Phase 2 (§9
of the brief: content work — explainers / "Why it matters" and definitions).
The wide-screen navigation rail (§6) is also still open. Small known nit: when the preview sheet opens, the map does not pan
the selected node above the sheet, so it can be hidden behind it.

## 2026-12-18 — Documentation and privacy cleanup

- README rewritten as a public-facing project document: what the tracker
  is, the four verification stages, how to view and use it, how the data
  is organized, and how updates are validated. Internal decision-log
  material was removed from the README.
- Personal names removed from this log, the data schema notes, the
  quarantine/claims editorial notes, and code comments in `www/js/app.js`,
  `scripts/validate.mjs`, and `scripts/playtest-graph-c.mjs`. Passages
  were reworded neutrally (e.g. "real-device testing" instead of naming a
  person or device). No data, verdicts, or behaviour changed.

## 2026-12-17 — Alpöge collection: human-proof lane flagged (obfuscation statement)

- Human-proof lane only: the Alpöge–Anonymous–Claude collection now carries
  a flagged note (`human_proof_flag` in `data/collections.json`). In its
  statement of December 15, 2026, the Advisory Group on Mathematics and
  Artificial Intelligence said the obfuscation in these proofs made the
  results unnecessarily difficult to understand — so "waiting on a
  human-readable reconstruction" is now sourced, not just an absence in the
  primary pages checked. Source registered as `quanta-aac-obfuscation-update`
  (Quanta Magazine update, secondary reporting) in `data/sources.json` and
  added to the collection's `source_ids`.
- The flag is about readability only: it is not a finding that any proof is
  wrong, and no formal, statement-match, peer-review, count, item, or stage
  changed. Attribution stays Alpöge–Anonymous–Claude, not an Anthropic entry.

## 2026-12-17 — local web app build (data December 16, 2026)

- Complete Material 3 web app in `www/` (Map / Updates / Claims / Labs),
  repo-ready for Capacitor; no GitHub writes, no APK built in this lane.
- Primary recheck 2026-12-17 01:52 ET: Sutherland ERH (page 2026-12-14 01:05
  UTC), abc (2026-12-15 14:23 UTC), Schanuel (2026-12-14 01:05 UTC),
  Rubinstein (2026-12-12 22:19 UTC), and openai/math current commit
  `d8a83e95f278` — all unchanged from the December 16 data; no verdict changed.
- Node style A (glyph centre + lab badge, lab-identity fallback
  only when no glyph/drawing is possible; plain-text OpenAI, no logo).
- Stage bars are milestones in words, never percentages; human-proof lane
  "none found"; 20 awaiting audit as titles only.

## 2026-12-17 — scope expansion audit

- ETP from arXiv:2512.07087v2 (2025-12-16): classical automation, formal
  partial (external graph extension), statement/peer waiting.
- Alpöge–Anonymous–Claude from Sutherland's MIT pages (2026-12-16 16:08 and
  15:38 UTC) and readable-edition README (commit 91ea0fd9): 41 statements,
  15 projects, 448 checks / 59 targets / 50 replays pass; 62 further listed,
  60 standalone, 480 checks pass. No lab entry established.
- Fermat from Sutherland's Beal page (2026-12-15 15:21 UTC): deduced from
  claimed Beal, not a Wiles formalization; held with the Beal decision.

## 2026-12-17 — full catalogue data (graph C, data lane)

- Prior shipped app + APK v1.0.1 backed up first to
  `../backups/app-v1.0.1-pre-graph-c-2026-12-17T1023ET/` (95 manifest
  entries verified; APK sha256 8cd8d91c…3700).
- Schema v2: `data/catalogue.json` imported reproducibly from the local
  Dec 17 expansion audit (`scripts/build-data.mjs --import-audit`, no
  network; the pending/quarantine `other` lane is stripped in the import).
  380 OpenAI families / 752 manuscripts / 17 disciplines, 253 Lean doc
  listed / 127 not, exact formalized count unknown (215 docs unfetched),
  86 exact-mapped + 372 unmapped challenges, Sutherland 5 families / 30
  challenges with OOM/interrupted/no-fresh caveats, Alpöge 41/59/62/60,
  graph 382 content nodes + 17 hubs. Snapshot, not timeline-scrubbed.
- Fixed the shipped Alpöge URL case (lowercase canonical) in sources,
  collections and actors; validator now refuses the wrong case, family
  verdicts, formalized counts, unbased mappings, scrubbed catalogues and
  pending candidates. Validator clean; `www/data.js` minified, offline.

## 2026-12-17 — graph C formal QA/fix (local Chromium only)

- Durable `scripts/playtest-graph-c.mjs`, screenshots `playtest-graph-c/`
  (32; old `playtest/` untouched). Real CDP input, phone 390x844 touch +
  desktop 1440x900 mouse: **83/83** — counts 382/380/752/17, hub sums,
  pan/pinch/wheel, filters All 382 / Lean/formal 255 / Waiting 127,
  Schanuel + unmapped-pool search, hub zoom, node tap family 383
  (Zilber-Pink caveats), 385, waiting 001, promoted cross-link/back,
  Alpöge, ETP, 3D spin pixel+state change, Updates/Claims/Labs, no
  range slider on Map/Updates and snapshot wording, KaTeX, no
  pending-candidate/Nexus/Formal Papers text on the checked screens,
  overflow/errors/offline, reload. Validator clean.
- Bugs fixed (scenarios B1-B5 in the script header): graph "Lean listed"
  implied 255 Lean docs -> "Lean/formal" with 253 + Alpöge/ETP (formal
  evidence, lean_doc null) spelled out; Claims list filter jumped scroll
  to top; phone default map dropped 2 hub labels + clipped search;
  zoomed labels across major circles/under zoom buttons; "1 challenges".
- Chromium-only perf (headless, --disable-gpu): script navigate+settle 970ms phone
  viewport / 685ms desktop, mean of 30 canvas draws 0.72/0.66ms. Real device,
  finger gestures, frame rate, physics feel, APK: unproven. No GitHub.

## 2026-12-17 — graph C shipped locally + debug APK v1.1.0

- Graph C adopted on Dec 17 for the real web/APK build:
  full catalogue, formalized prominent and unformalized formal-waiting /
  filterable, 2D clustered hubs by default with a 3D toggle. The design
  uses an Obsidian-like clustered graph rather than a multicolour background.
- Counts / honesty: 382 content nodes + 17 discipline hubs; 380 OpenAI
  families / 752 manuscripts; 253 with a Lean doc listed / 127 waiting.
  Exact formalized count is unknown (215 docs unfetched), so no exact
  formalized total is claimed. The "Lean/formal" filter shows 255 =
  253 Lean-doc-listed + Alpöge and ETP (formal evidence, `lean_doc` null),
  spelled out in the UI. Catalogue is a snapshot, not timeline-scrubbed
  (no range slider on Map/Updates). Validator clean; pending/quarantine
  candidates are stripped in the import and refused by the validator —
  none shipped.
- Backup before the change: `../backups/app-v1.0.1-pre-graph-c-2026-12-17T1023ET/`
  (prior shipped app + APK v1.0.1).
- QA: formal Chromium playtest **83/83**, phone 390x844 touch + desktop
  1440x900 mouse, 32 screenshots in `playtest-graph-c/` (details in the
  graph C formal QA/fix section above).
- APK rebuilt locally from the current fixed `www/`:
  `../apk-manual/build/ai-formal-proof-tracker-debug.apk`, versionName
  1.1.0 / versionCode 3 (from 1.0.1 / 2), 2,261,128 bytes, sha256
  `b4eb9e278b3f471fe4a98c264f55051b3012850ebc2778edeac5d9d0953b40d1`.
  Placeholder package `io.github.aiformaltracker` unchanged, minSdk 24,
  targetSdk 36, manual native WebView shell (not Capacitor/Gradle),
  debug-signed, apksigner Verifies (v2 true, v3 true, 1 signer), no
  permissions declared at all (no INTERNET). 38 `assets/www/` files;
  every packaged file's sha256 matches the current shipped `www/`
  (data.js `2c9e62b5…cfef1`, js/app.js `7ab91c28…f6c`,
  css/app.css `06fad7f7…e97a9`). A `unzip | grep -q` pipefail/SIGPIPE race
  in `build-apk.sh` verification was fixed (listing captured once); the
  APK itself had no packaging issue and no web UI/data was changed.
- Statically verified only. Unproven: install/launch on a real phone,
  emulator run, finger pan/pinch, 3D spin feel / frame rate / physics,
  safe-area/back behaviour, external links, on-device offline, and
  legibility on a real screen. No GitHub fetches or writes, no publishing,
  no contacts.

## v1.1.1 (Dec 17, real-device fixes)

- Real-device testing of v1.1.0: 2D pan/pinch smooth, hub/node taps correct,
  Schanuel search/open/Android back alright, external links good, 3D fun —
  but the 3D spin moved opposite to his finger, and device screenshots showed
  the title clipped at the top, oversized 3D hubs/glyphs, and a Catalogue
  sheet taking ~1/3 of the screen.
- 3D spin: `G.ry -= dx*.008` (rx sign kept). Measured, not guessed: on
  v1.1.0 a +120px right drag moved the front-most tracked node LEFT 239px
  and a +110px down drag moved it DOWN 124px; after the fix the same drags
  move it RIGHT 73px and DOWN 124px. Playtest B6 asserts both directions
  from tracked node positions on phone and desktop.
- Safe area: web CSS now pads the map header and section heads with
  `env(safe-area-inset-top)`; the native shell also applies an initial
  status-bar-height padding before the insets listener refines it.
  Playtest B7 simulates a 34px inset (title top 48px, padding 48px) and
  asserts no clipping at zero inset.
- Polish, same graph C and data: 2D hubs 13 -> 11.5px, 3D hubs capped at
  12.5px, major nodes capped at 10px in 3D / 12.5px in 2D; hub labels
  collide only against hubs/labels (painted over plain dots with a dark
  stroke), fall back below -> above -> second row, and far-side 3D hub
  labels (z>120) are skipped; node labels still yield to major circles.
  Catalogue sheet: short visible note + collapsed "What Lean/formal
  means" details — phone canvas 465px at 390x844, 536px at 412x915.
- QA: validator clean; playtest-graph-c 95/95 (phone 390x844 touch,
  desktop 1440x900 mouse, plus a 412x915 phone-aspect subset), screenshots
  inspected. Prior v1.1.0 app/APK backed up at
  `backups/app-v1.1.0-pre-v1.1.1-2026-12-17/`.
- APK rebuilt: versionName 1.1.1 / versionCode 4, 2,261,128 bytes, sha256
  `b7388fd15f055335a598154eb92a82c9d30f18eae777ba59cab94670d1661823`,
  package `io.github.aiformaltracker` unchanged, same debug key,
  apksigner Verifies (v2/v3, 1 signer), no permissions at all, 38
  `assets/www/` files all identical to shipped `www/`. Clean-named copy
  at project root: `ai-formal-proof-tracker.apk` (same sha256).
- Statically verified only; 3D spin direction and the title still to
  be retested on a real device. No GitHub fetches or writes, no publishing.

## Text-only repo rework (Dec 17, connector snapshot)

- The build was reworked so a GitHub connector UTF-8 snapshot upload
  alone suffices, instead of manually drag-uploading binaries.  Local
  only; no GitHub fetches or writes.
- Mechanism: all 29 used binaries (9 `www/assets` images — including the
  Sutherland CC BY-SA photo and the manuscript/hero images — and 20 KaTeX
  woff2 fonts; 1,687,287 bytes total) are stored as wrapped base64 UTF-8
  payloads in `binary-assets/` with a size+SHA-256 `manifest.json`.
  `scripts/materialize-assets.mjs` (dependency-free, no network) decodes and
  hash-verifies them; `scripts/encode-binary-assets.mjs` regenerates payloads
  after an intentional asset change.  Decoded binaries are `.gitignore`'d.
  Base64 for every class was chosen over an npm-package restore for the fonts
  because it is uniform, offline, and hash-exact — no CI network dependency.
- One build command everywhere: `npm run build` = validate + build-data +
  materialize-assets.  Pages workflow runs it before the Pages upload;
  Android workflow runs it before `npm install` / Capacitor sync.
- Clean-tree proof (scratch copy with all decoded binaries deleted):
  `npm run build` regenerated 29/29 binaries byte-identical to the pre-rework
  shipped files (SHA-256 vs backup `backups/app-pre-textonly-2026-12-17/`),
  the regenerated `www/` tree is identical to the shipped tree, validator
  clean, and the graph-C playtest against the materialized tree passed 95/95.
- Snapshot simulation (repo set respecting `.gitignore`): **67 files,
  11,216,039 bytes (10.70 MiB)** — within the connector limits (<= 2000 files,
  <= 16 MiB); every file valid UTF-8; targeted credential scan clean (no
  private keys, token formats, credential assignments, or surrogates; the
  word "secret" occurs only inside catalogue manuscript titles); no keystore,
  APKs, backups, or playtest screenshots in the set.
- No `www/` content changed (byte-identical), so the v1.1.1 APK stands as
  shipped; no APK rebuild was needed.
