# Direction brief: AI Formal Proof Tracker v2

**For:** the Muse that builds and maintains this app.
**From:** the project owner, via a review of v1.1.1 (commit `cd2eb01`) on December 18, 2026.
**Status:** approved direction. Phases 1–3 were built on 2026-12-18 (v2.0.0); see `docs/MUSE_HANDOFF.md` for what was done and what is still open. It replaces any earlier guidance about audience or tone. It does **not** replace the data rules in `README.md`, `data/SCHEMA.md` or `scripts/validate.mjs`: those still win wherever they conflict with this brief.

---

## 1. What changes, in one paragraph

The tracker keeps its strict, sourced data. What changes is who it is for and how it feels. The main reader is now a **casual STEM fan**: an engineer, a programmer, a science-curious student or an early undergraduate in maths or a nearby field. Undergraduates are the second audience. The app must feel like a **native Material 3 Android app** first. The browser version must work well, but it is secondary, and there is no iOS build. Every screen leads with plain language. The existing audit detail stays in the app, collapsed behind a **"Details"** expander. A new **Learn** tab adds a primer, a glossary and other learning features.

## 2. Decisions already made by the owner

| Topic | Decision |
| --- | --- |
| Audit detail | Keep it, collapsed behind a "Details" expander on each screen. |
| Main audience | Casual STEM fans first, then undergraduates. |
| Platforms | Android is the priority. The browser version only needs to work when opened from a link (for example the GitHub Pages URL). No installable web app (PWA) for now, and no iOS work. |
| Visual style | Material 3 on Android. Keep the dark navy theme and add a light theme. |
| Learning features | Welcome: primer, glossary, tour, follow, share and so on. |
| New explanatory text | Allowed: "why it matters" text and definitions, labelled as editorial. |
| Check names | Keep "Formal", "Statement" and "Peer review" as the UI names. Explain them; don't rename them. |
| Quizzes | None. Users are never quizzed. |
| Process | Work in the phases below. Each phase is one release. |

## 3. Rules that must not break

These rules come from the existing project and must hold in every screen, explainer, notification and share card. If friendlier wording conflicts with a rule, the rule wins.

1. The three checks (formal check, statement match, peer review) stay **separate**. No combined score, percentage, rating, ranking or progress bar with a percentage.
2. "Unverified" or "not found in the sources checked" is never shown as "none exists".
3. Classical automation is never called AI discovery. Formalizing a human proof is never called a new proof.
4. "Lean doc listed" or "Has Lean code" is never presented as an independent passed check.
5. Words such as **proved**, **solved** or **settled** appear unqualified only when all three checks have passed. Otherwise write "claims to prove", "says it proved" or similar.
6. Explainers (new editorial text) describe the problem and why it matters. They **never state or imply a check result**. They carry a visible "Explainer" label.
7. No audit fact is deleted to simplify a screen. It moves into Details.
8. No OpenAI logo. Lab names stay plain text, as `README.md` explains.
9. All mathematics stays LaTeX rendered by the bundled KaTeX. The app stays fully offline: no CDN, no remote fonts and no analytics.
10. The validator must stay clean. Extend `scripts/validate.mjs` for new data files; never weaken an existing check to get a build through.

## 4. Who the reader is and how to write for them

**The casual STEM fan.** They know what a prime, a function or a derivative is. They have heard of the Riemann hypothesis and follow AI news. They don't know Lean, what "statement match" means, or why a passing computer check isn't the end of the story. They use the app for a few minutes at a time, often on a phone.

**The undergraduate.** They are taking or have taken courses in analysis, algebra or discrete maths. They want the precise statement, to know which courses a result connects to, and how to look at the Lean code.

**Voice rules.**

- Lead with the answer: what was claimed, and where it stands.
- Use short sentences (about 20 words or fewer) and second person ("you") in explainers and the primer.
- Define each technical term the first time it appears on a screen, or link it to the glossary.
- Prefer concrete words: "a computer checked every step" rather than "the formal check passed".
- No hype words: "breakthrough", "revolutionary", "game-changing" and similar.
- No exclamation marks, and no emoji in content.
- Keep exact dates. Use "Dec 15" style on cards and "December 15, 2026" in Details.

## 5. Check names and plain-language labels

**Keep the three check names exactly as they are: "Formal", "Statement" and "Peer review".** Also keep the "Released" stage name and the existing state words ("Passed", "Partial", "Waiting", "Failed", "Disputed"). Don't rename them. Make them understandable instead: each check name gets a one-tap explainer (tapping the name or its ⓘ opens a small bottom sheet), and each has a glossary entry.

| Check (internal key) | UI name | One-tap explainer |
| --- | --- | --- |
| `formal_check` | **Formal** (unchanged) | A proof assistant such as Lean checked every logical step. |
| `statement_match` | **Statement** (unchanged) | Someone confirmed the computer proved the famous problem, not a weaker look-alike. |
| `peer_review` | **Peer review** (unchanged) | Mathematicians in the field read and accepted it. |

Rename these other labels in the main UI. Keep the original wording in Details so the two can be matched up.

| Current label | New UI label | One-line explainer |
| --- | --- | --- |
| Human proof lane | **Human-readable proof** | A version people can read and learn from, not just a computer can check. |
| "Lean doc listed" | **Has Lean code** | The lab published Lean code. Nobody independent has checked it yet. |
| "Not timeline-scrubbed", "snapshot" notes | Move to Details | Readers don't need these on the main screen. |
| "Catalogue family 384" and similar | Move to Details | Use the result's mathematical name instead. |

Labels live in `STAGES` and `WORD` near the top of `www/js/app.js` (lines 21–22 in v1.1.1). Leave the check names there as they are, and never change the internal keys, so the data and validator are unaffected.

## 6. Navigation and information architecture

Replace the four tabs (`TABS` in `www/js/app.js`, line 691 in v1.1.1) with five:

| Tab | Material Symbol | Purpose |
| --- | --- | --- |
| **Explore** | `hub` | The current map, with a "Start here" row of hand-picked results. |
| **Latest** | `newspaper` | The current Updates tab, rewritten as a plain-language feed of dated cards. Followed results come first. |
| **Results** | `format_list_bulleted` | The current Claims list, with search and filters. |
| **Learn** | `school` | New: primer, glossary, discipline guides, "How to read this app". |
| **Labs** | `science` | The current Labs tab. Catalogue statistics and checker caveats move here from Updates. |

Settings (theme, reading level, about, data date) opens from a gear icon in the top app bar, not a tab.

On screens wider than 840 px, replace the bottom bar with a **navigation rail** on the left, and show **list and detail** side by side on Results and Latest.

## 7. Page template for every result

Claim, family and collection pages all use this order. Today these are `claimScreen`, `familyScreen` and `collectionScreen` in `www/js/app.js`.

1. **Top app bar.** A back arrow, the short title, and share and follow (star) actions.
2. **Headline.** One plain sentence on what was claimed, with the lab and date underneath.
3. **Where it stands.** Three status chips (Formal, Statement, Peer review), each with a Material Symbol and a state word. Under them is a one-line summary built from the states, for example "The computer check passed. Experts haven't reviewed it yet." Generate this sentence from the data, never write it by hand, so it can't drift from the evidence.
4. **Why it matters.** The editorial explainer (Section 9), with its "Explainer" label. If there is none yet, show the discipline's intro and a "More soon" note.
5. **The statement.** The precise LaTeX statement, as now. Terms in the glossary are underlined and open a glossary bottom sheet.
6. **Related.** The discipline, the parent family and related results.
7. **Details** (collapsed by default). Everything currently on the page: catalogue numbers, "lab's wording, not a tracker verdict", commits, checker records and caveats, the per-stage evidence screens, the human-proof lane notes and all source links. Use a Material expansion panel, and remember whether it was open.

The first screenful on a phone (about 800 px tall) must show at least the headline, the three chips and the start of "Why it matters". The large manuscript hero image moves below "The statement", or becomes a small thumbnail that opens full screen.

## 8. Android-native work (Phase 1, highest priority — built 2026-12-18, v1.2.0; see UPDATE_LOG for status and the android/ deviation)

Each item lists what to do, then how you will know it is finished.

1. **Back navigation.** Use hash routes for every screen (`#/explore`, `#/result/<id>`, `#/family/<id>`, `#/learn/glossary/<term>` and so on), with `history.pushState` and a `popstate` handler. In Capacitor, add `@capacitor/app` and handle `backButton`. It closes an open sheet first, then goes back a screen, and exits only from the Explore root.
   *Done when:* on a phone, Back from a family page reached from the map returns to the map at the same zoom. Back on Explore closes the app. Reloading a deep link opens that screen.
2. **Icons.** Replace the text characters ◇ ◷ ☰ ⬡ with Material Symbols Rounded, bundled offline as a subset font or SVGs (stored as base64 under `binary-assets/` per the README's text-only rule).
   *Done when:* no icon depends on a system font glyph.
3. **App icon and splash.** Add an adaptive launcher icon (a single maths glyph such as ζ or ∀ in light ink on `#0D1020`, with no lab logo) and an Android 12+ splash screen using `@capacitor/splash-screen`. Generate them with `@capacitor/assets`.
4. **System bars.** Add `@capacitor/status-bar` with an edge-to-edge layout, bar colours matched to the theme, and the existing `env(safe-area-inset-*)` padding kept.
5. **Motion.** Use a Material shared-axis (horizontal) transition into detail screens, a fade-through between tabs, and a bottom sheet that slides up. Use the View Transitions API where available, with a CSS fallback. Disable all of it under `prefers-reduced-motion: reduce`.
6. **Touch.** Add Material ripples on all buttons and rows. Add `@capacitor/haptics` light impact on tab change, node select and follow. Minimum touch target 48 × 48 dp, including map nodes at default zoom on a 412 px-wide screen.
7. **Map preview sheet.** The first tap on a map node opens a bottom sheet with the title, headline, three chips and an "Open" button, instead of navigating straight to the page.
8. **Type and colour.** Move to the Material 3 type scale (Display / Headline / Title / Body / Label tokens as CSS variables). Add a light theme following `prefers-color-scheme`, with a manual override in Settings. Optionally use Material You dynamic colour on Android 12+.
9. **Fast start.** Render the app shell and skeleton cards before `data.js` (currently about 4 MB) finishes parsing. Split the catalogue so family abstracts load on demand.
   *Done when:* first paint happens before the data is parsed.
10. **Saved state.** Remember the last tab, filters, Details open/closed, reading level, theme and followed results (`@capacitor/preferences`, falling back to `localStorage` on the web).
11. **Release build.** Commit the generated `android/` project so the icon, theme and plugin settings are versioned. Extend `.github/workflows/android.yml` to build a **signed release AAB and APK**, using a keystore from GitHub Actions secrets (never committed). Make `versionCode` and `versionName` follow `package.json`.
12. **Web page clean-ups.** Add `<meta name="description">` and Open Graph tags, so a shared link shows a preview card. Remove the duplicate favicon `<link>` in `www/index.html`. Do **not** add a web app manifest or service worker for now: opening the GitHub Pages link in a browser is enough.

## 9. Content work (Phase 2)

### 9.1 Explainers (new file `data/explainers.json`)

```json
{
  "explainers": [
    {
      "id": "explainer-erh",
      "target": { "kind": "claim", "id": "<claim id>" },
      "headline": "One plain sentence on what was claimed.",
      "why_it_matters": ["Paragraph 1", "Paragraph 2"],
      "prerequisites": ["complex analysis", "algebraic number theory"],
      "glossary_terms": ["zeta-function", "number-field"],
      "further_reading": [{ "label": "…", "url": "…" }],
      "kind": "editorial",
      "written_at": "2026-12-18",
      "reviewed_by": null
    }
  ]
}
```

- `target.kind` is one of `claim`, `family`, `collection` or `discipline`.
- The rules in `data/SCHEMA.md` apply: LaTeX for all maths in prose, and stable kebab-case ids.
- The validator must refuse any explainer that contains status words (passed, verified, proved, solved, settled, peer-reviewed, confirmed) when they describe the target's own result. It must also refuse percentages and scores. Add these checks to `scripts/validate.mjs`.
- Explainers are secondary material and never evidence, as the `explainer` resource kind already is in `SCHEMA.md`.
- **Write first:** the 4 promoted claims, the Alpöge–Anonymous–Claude collection, the Equational Theories Project and all 17 discipline hubs. Family explainers come later, most-viewed first.
- `reviewed_by` stays `null` until the owner reviews it. Show unreviewed explainers with the label "Explainer · draft".

### 9.2 Glossary (new file `data/glossary.json`)

Each entry has `id`, `term`, `short` (one line), `body` (one or two short paragraphs), an optional `latex_example`, `see_also[]` and `kind: "editorial"`. Start with about 60 terms. They must include: proof, theorem, conjecture, lemma, counterexample, proof assistant, Lean, Coq/Rocq, Isabelle, formalization, kernel, axiom, statement match, peer review, preprint, manuscript, automation, AI discovery, number field, zeta function, Riemann hypothesis, critical strip, prime, radical (as in $abc$), transcendental number, and one or two core terms per discipline. Glossary terms are matched in rendered prose and underlined once per screen.

### 9.3 Rewrites of existing screens

- **Latest** (currently `updates()`): turn each event into a plain card with a date, one sentence and a link to the result. Move the "OpenAI catalogue" and "Sutherland" statistics cards into Labs, inside Details.
- **Explore header:** replace "380 OpenAI families · 752 manuscripts · 17 disciplines · Alpöge–Anonymous–Claude · ETP" with one line, such as "Maths results that AI helped prove, and how far each has been checked", followed by a "Start here" row. Move the "Catalogue · Dec 17, 2026 · snapshot, not timeline-scrubbed" sheet text into Details.
- **Family pages:** the lab's abstract stays, under a heading "In the lab's words", below the explainer. The eyebrow "OPENAI FAMILY 381 · TOPOLOGY · CATALOGUE RECORD, NOT A PROMOTED CLAIM" becomes a small "Topology" chip, and the rest moves to Details.

## 10. Learning features (Phase 3, plus the primer in Phase 2)

In build order:

1. **Primer: "How AI proofs get checked"** (Phase 2). Five swipeable cards, shown once on first launch and kept in Learn:
   - What a proof is.
   - What a proof assistant does.
   - Why a computer check isn't the end of the story.
   - What the Statement and Peer review checks add after a Formal pass.
   - How to read this app.

   The primer only explains. It has no questions, quiz or check at the end.
2. **Glossary screen** (Phase 2). Searchable, A–Z, with linked terms.
3. **Map tour.** A three-step coach-mark overlay on first visit to Explore: what the clusters are, what the node styles mean, and how to filter or search.
4. **Discipline pages.** One per hub: a plain intro, the undergraduate courses it connects to, its explainer-backed results first, then the rest.
5. **Reading level** (Settings: *Simple* or *Student*). Student mode moves the LaTeX statement above "Why it matters", shows prerequisite chips and shows a "View Lean code" link on the main page instead of in Details.
6. **Follow.** A star on any result. Followed results appear first in Latest. With `@capacitor/local-notifications`, notify when a new data release changes one of their checks. The app ships its data, so the check runs when the app updates; there is no server.
7. **Share card.** Render an image card (title, three chips with states, data date, app name) and share it with `@capacitor/share` (the Web Share API on the browser). The card must show all three checks, never a subset.
8. **Lean peek** (Student mode, later). A short annotated excerpt of the formal statement next to the LaTeX, with plain notes on what each line says.

Do **not** add quizzes, points, streaks, badges, leaderboards or any form of score. They conflict with the app's "no scores" principle.

## 11. Testing and acceptance for every release

- `npm run build` passes, with the validator clean, including the new explainer and glossary checks.
- Extend `scripts/playtest-graph-c.mjs` to cover:
  - the back navigation sequence;
  - the Details expander;
  - glossary sheet open/close;
  - theme switch;
  - first-paint-before-data.
  Run it on both phone and desktop viewports.
- Manually test the APK on at least one real Android phone before tagging a release: back gesture, rotation, dark and light mode, offline (airplane mode) and the share sheet.
- Lighthouse on the web build: accessibility at 90 or above.
- No new network requests at runtime. Verify by running offline.
- Add an `UPDATE_LOG.md` entry per release in the existing style.

## 12. Phases at a glance

| Phase | Theme | Contents | Gate before the next phase |
| --- | --- | --- | --- |
| 1 | Feels like an app | Section 8, items 1–12 | Tested on a real Android phone; back gesture and offline confirmed |
| 2 | Reads for people | Section 5 labels, Section 7 template, Section 9 content, the primer and glossary | First explainers reviewed by the owner and fact-checked against sources |
| 3 | Learn and share | Section 10, items 3–8 | — |

## 13. Things not to do

- Don't remove or reword any audit fact except by moving it into Details.
- Don't add remote fonts, CDNs, analytics, trackers or accounts.
- Don't build an iOS target.
- Don't add AI-generated images or diagrams presented as mathematical evidence.
- Don't change data ids or internal status keys. Rename labels only in the UI.
- Don't rename the Formal, Statement and Peer review checks.
- Don't add quizzes, tests or questions for users anywhere in the app.
- Don't add a web app manifest, service worker or "install app" prompt for the browser version yet.
- Don't merge Formal, Statement and Peer review into one indicator, colour or sentence that hides a missing check.
