# Data schema (v0)

Brief contract. `SPEC.md` §4 is the authority and `scripts/validate.mjs` is the enforcement; where this file and the spec disagree, the spec wins.

All collections are wrapped in their plural key — `{"claims": [ … ]}` — except `meta.json`, which is a bare object. IDs are stable kebab-case, never reused or renamed when a title changes. Coordinates are hand-placed map units on a **1000 × 640** map, not pixels. Timestamps are ISO 8601 with offset and keep the primary source's offset; date-only values stay dates. Every fact carries its source.

**Mathematical notation is LaTeX (SPEC §1.6).** Prose fields carry `$...$` / `$$...$$` LaTeX, rendered with bundled KaTeX; no Unicode mathematics or plain-text approximations. `formal_text` is verbatim proof-assistant code and exempt, as are ids, URLs, commits, declaration and file names, dates, and counts. The validator refuses obvious plain-text mathematics and unbalanced delimiters in prose, quarantine included.

**Events are the source of truth; verdicts are derived.** There is no current-status field, and no overall score, percentage, merged verdict, ranking, or probability field exists to fill in — the validator refuses them by name.

| File | Records |
|---|---|
| `fields.json` | Territories: `id, name, parent, color, polygon [[x,y]…], label {x,y}` |
| `claims.json` | One node per major claim (below) |
| `events.json` | One primary development each (below), append-mostly |
| `sources.json` | Registered primary sources: `id, kind, actor_id, url, registered_for[], check_method, last_seen`. Secondary kinds (`news`, `social`, `podcast`, `explainer`, …) may be registered as pointers but can never carry a track change |
| `actors.json` | Labs, people, journals: `id, name, kind, affiliation, relationships[] {to, kind, note, source_id}`, optional `checker_profile`. What a checker checked is derived from events, never stored on the profile |
| `releases.json` | First-class groupings: `id, title, lab, lab_id, source_id, event_at, event_precision, commit, note`. A commit or announcement establishes a release; sharing a lab or month does not |
| `evidence.json` | Supporting images/documents: `id, claim_id, event_id, challenge_id, kind, title, caption, source_id, url, captured_at` or `retrieved_at`, `rights_basis`, `alt_text` (images), `text_summary` or `summary` (documents/logs), `shows, does_not_establish`. Link only unless the rights basis is documented; an artifact is never the source of a verdict |
| `connections.json` | Meaningful links only: `id, from, to, kind, label, source_id, valid_from`. `same_release` is derived from `release_id`, never hand-stored; field membership is territory, never a line |
| `landmarks.json` | Open-conjecture reference layer: `id, name, fields[], position, statement_summary, source_id, status_checked_at, timeline_from, timeline_until`. No badges, lag, settlement, bounties, or expected dates. Aaron approves every landmark |
| `meta.json` | `schema_version, generated_at, last_successful_check, coverage_notes, data_date` |
| `quarantine.json`, `rejected.json` | Candidates awaiting Aaron, and rejected candidates with reasons. Never on the map and never with verdicts; the bundle carries quarantine titles/dates only for the awaiting-audit queue |

## Claims

`id, title` (the mathematical name, not the lab's headline), `claim_summary, lab, lab_id, authors[], ai_role {primary, secondary[], source_id, note}, proof_assistant, result_class, release_id, targets_landmark_id, fields[], secondary_fields[], position {x, y, placed_by, note}, artifact {repository, public, access_note}, challenges[] {id, name, named_result}, resources[] {kind, label, url}, settlement_requirements[], statement_view, entered {approved_by, approved_at, inclusion_note}`

- `result_class`: `research` | `competition_landmark` | `counterexample`. There is no benchmark class, and a competition result is never encoded as research.
- `ai_role.primary` is the SPEC §2.2 taxonomy, as described by a primary source. `unclassified` is quarantined for Aaron, not guessed.
- `resources.kind`: `repository, manuscript, checker_page, statement_review, journal, reference_library, explainer`. Explainers are secondary and never evidence; the UI shows primary resources first.
- `settlement_requirements[]`: `id, track, requirement, basis, source_id, recorded_at, satisfied_by_event_id`. Every track that has not passed names its missing evidence; a requirement is satisfied only by a primary event on that claim *and that track*, and is never deleted.
- `statement_view`: ordinary statement (labeled quotation or paraphrase) beside the formal one. Displayed formal text requires `repository, file, declaration`, and an exact `commit` — the pin is mandatory, flat (`formal_text`, `commit`, …) or nested under `formal`. Absence is explicit, never silently today's file.
- A claim is never deleted. Retraction is an event.

## Events

`id, claim_id, kind, event_at, event_precision, found_at, published_at, source_id, actor_id, summary, detail, commit, track_changes[] {track, to, scope, gap}, challenge_results[] {challenge_id, result, note}, caveats[], trust_base[] {item, status, note, source_id}, not_checked, supersedes, corrects`, plus `event_date_note` where a page timestamp is the only evidence.

- Three dates, kept apart: `event_at` (when it happened, per the primary source), `found_at` (when the tracker recorded it), `published_at`. `event_precision`: `second | minute | day | month | year | unknown`; an unknown date stays in quarantine.
- Tracks: `formal_check | statement_match | peer_review`. Badges, exactly five: `passed | partial | unverified | failed | disputed`. A running or incomplete check is not a sixth badge — it is partial or unverified with the gap naming it.
- `partial` always carries a one-line `gap`. `disputed` requires at least two `positions`, each with a registered `source_id`. Peer-review `passed` requires a journal or equivalent record.
- Every check or statement-review event supporting a track carries a `trust_base`; `status` is `assumed | checked | not_checked | not_applicable | unknown`, each sourced, and `unknown` / `not_applicable` say why. An absent field never means "fine."
- Commit hashes are copied from sources and pattern-checked, never generated. Corrections are events referencing `corrects`; history is never rewritten silently.

Derived state per claim: for each track, the latest track change (file order breaks timestamp ties, since data is append-mostly), else `unverified` with no event — because nothing happened.

## Node identity and proof languages (Aaron, 2026-12-17 01:53 ET)

Node style A wins: `node_glyph` — a claim-specific mathematical glyph (LaTeX in `$...$`) or simple drawing — is the node centre, with a small lab badge. Only when no mathematical symbol or simple drawing is possible (`node_glyph` absent/null) does the renderer fall back to the identity of the AI lab mainly making progress on the claim (`lab`). Actual lab logos only where the lab's terms/permission allow (OpenAI's guidelines require permission, clear space and standalone use, so OpenAI is plain text); otherwise plain-text lab identity. `proof_assistant` is a free label, not Lean-only: Lean, Coq/Rocq, Isabelle, Agda, HOL Light, Metamath and others are eligible when a primary artifact exists; the badge shows the recorded language.

## Scope expansion (Aaron, 2026-12-17 01:57 ET)

Eligible, with honest role labels: `classical_automation` (automated theorem provers / classical search materially produced the proof — never AI discovery) and `ai_formalized_human_proof` (AI formalized an existing human proof — never a new proof; the human proof and its authors stay credited). Primary-source audit still gates data and verdicts. `collections.json` holds one release as one card: `items[]` each carry the three separate track badges, grouped material stays grouped, and a collection has no map position (validator-enforced). Promote an item to a claim node only when genuinely major and individually audited, including statement match.

## Catalogue snapshot (schema v2, 2026-12-17)

`catalogue.json`, generated reproducibly by
`node scripts/build-data.mjs --import-audit ../expansion-audit-2026-12-17`
(local audit files only; provenance hashes in `catalogue.meta.provenance`),
ships in `window.TRACKER_DATA.catalogue` beside the unchanged claim fields:

- `meta`: `split, as_of, publication_status, openai_commit, counts, caveats,
  sources, snapshot {label, as_of, openai_commit, timeline_scrubbed:false,
  note}, coverage {lean_docs_listed/fetched/unfetched,
  exact_formalized_manuscript_count:null + note, missing_family_numbers,
  disciplines}, field_labels, provenance`.
- `openai`: `families[380], manuscripts[752], challenges_pool_all_known[458],
  releases_history[8], doc_paths_not_exact_mapped, unmapped_receipts[12],
  peer_review_scope, checker_counts` — the audit record shapes verbatim, plus
  `families[].promoted_claim_ids`. Families are `record_kind:
  catalogue_family`, never claims: no badges/glyph/position/settlement/
  statement view, `checker_progress.family_verdict` always null, six
  separate `tracks_display` rows, lab text labelled in `meta.field_labels`.
- `alpoge_collection`: counts, 41 `published_statements`, 62
  `further_theorems` (60 standalone), projects, sources; not an Anthropic
  entry.
- `graph`: `meta, nodes[399], edges[1227]` — 382 content nodes (380 families
  + the Alpöge collection + the ETP claim) + 17 discipline hubs;
  deterministic sha256 seeds; sourced edge kinds only. Family nodes carry
  `lean_doc, formal_waiting, promoted_claim_ids, checked_challenges, status`;
  the two extra nodes have `lean_doc:null, formal_waiting:false` and an
  explicit `formal_evidence`, so no Lean-doc claim is invented for them.
- `promoted_overlays[3]`: Schanuel in 382, abc in 383, Extended Riemann in
  384, each with its basis. Counts never add claims to families; Beal/FLT is
  family 385 only.

The catalogue is a labelled snapshot, never timeline-scrubbed (directory
dates are not release dates). Pending candidates and quarantine material
never ship. Catalogue heroes do not exist: abstract text + commit-pinned
links only. The validator enforces all of the above plus count
reconciliation, mapping bases, checker commit/date/scope/caveats, and the
refused formalized count while Lean-doc coverage is 38 of 253.
