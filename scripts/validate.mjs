// Validator for the AI Formal Proof Tracker (SPEC.md §7.4, v0-applicable rules).
//
// Usage:
//   node scripts/validate.mjs [dataDir] [--check-links]
//
// Default run makes NO network requests. --check-links additionally HEAD-checks
// source URLs (a dead previously-good link is a warning, never a deletion —
// history does not vanish because a page moved, §7.4).
//
// Exit code: 0 = valid (warnings allowed), 1 = errors, 2 = could not load.
//
// The pure functions (validateData, deriveClaimState, loadData) are exported so
// scripts/test.mjs can run refusal tests on mutated copies in memory.

import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const TRACKS = ["formal_check", "statement_match", "peer_review"];
export const BADGES = ["passed", "partial", "unverified", "failed", "disputed"];
export const RESULT_CLASSES = ["research", "competition_landmark", "counterexample"];
export const AI_ROLES = [
  "ai_discovered_proof", "ai_generated_formalization", "ai_counterexample",
  "human_ai_collaboration", "ai_formalized_human_proof", "ai_assisted",
  "human_formalization", "benchmark", "unclassified", "classical_automation",
];
export const EVENT_KINDS = [
  "claim_released", "manuscript_posted", "repository_update", "independent_check",
  "self_reported_check", "statement_review", "peer_review", "correction",
  "retraction", "dispute", "artifact_released", "artifact_withdrawn",
];
export const PRECISIONS = ["second", "minute", "day", "month", "year", "unknown"];
export const TRUST_STATUSES = ["assumed", "checked", "not_checked", "not_applicable", "unknown"];
export const CONNECTION_KINDS = [
  "implies", "depends_on", "same_project", "shared_method", "shared_library",
  "corrects", "supersedes", "refutes", "competing_claim",
];
export const RELATIONSHIP_KINDS = [
  "same_lab", "employed_by", "funded_by", "collaborator", "coauthor", "none_known", "unknown",
];
export const EVIDENCE_KINDS = ["image", "document", "log", "diagram", "statement_excerpt"];
export const RESOURCE_KINDS = [
  "repository", "manuscript", "checker_page", "statement_review", "journal",
  "reference_library", "explainer",
];

// §1.2 / §7.4: there is no merged verdict to fill in. These keys may not appear
// anywhere in claim/event/landmark records.
const FORBIDDEN_KEYS = new Set([
  "overall_score", "verdict_score", "merged_verdict", "overall_verdict",
  "overall_status", "reliability_percentage", "percent_verified",
  "completion_percentage", "verification_percentage", "probability_correct",
  "success_probability", "ranking", "leaderboard_rank",
]);

const COLLECTIONS = [
  "fields", "claims", "events", "sources", "actors",
  "releases", "evidence", "connections", "landmarks", "collections",
];
const CORE = ["fields", "claims", "events", "sources", "actors"];

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === "string" && v.trim() !== "" ? v : null);
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const COMMIT_RE = /^[0-9a-f]{7,64}$/i;

/** Load data/*.json from a directory. Missing non-core files become empty
 *  collections (recorded in data._missing); malformed JSON throws. */
export function loadData(dataDir) {
  const data = { _missing: [] };
  for (const name of COLLECTIONS) {
    const path = join(dataDir, `${name}.json`);
    if (!existsSync(path)) { data[name] = []; data._missing.push(name); continue; }
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    // Contract: wrapped plural keys, e.g. {"claims": [...]}. Accept a bare
    // array defensively, but the wrapped form is the schema (data/SCHEMA.md).
    data[name] = Array.isArray(parsed) ? parsed : arr(parsed?.[name]);
  }
  // Quarantine and rejected candidates are not shipped to the map, but their
  // prose is held to the notation rule (§1.6, §7.4), so a candidate does not
  // arrive needing a rewrite. build-data.mjs keeps them out of the bundle.
  for (const name of ["quarantine", "rejected"]) {
    const path = join(dataDir, `${name}.json`);
    data[name] = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
  }
  const metaPath = join(dataDir, "meta.json");
  if (existsSync(metaPath)) data.meta = JSON.parse(readFileSync(metaPath, "utf8"));
  else { data.meta = null; data._missing.push("meta"); }
  // Schema v2 catalogue snapshot (data/catalogue.json): a distinct record
  // kind from claims — families/manuscripts/challenges/checker records,
  // the Alpöge collection detail, the graph, and promoted-claim overlays.
  // Editorial learning content (brief §9): explainers and glossary. Secondary
  // material, never evidence; optional files, validated when present.
  for (const name of ["explainers", "glossary"]) {
    const path = join(dataDir, `${name}.json`);
    data[name] = existsSync(path) ? arr(JSON.parse(readFileSync(path, "utf8"))?.[name]) : [];
  }
  const cataloguePath = join(dataDir, "catalogue.json");
  if (existsSync(cataloguePath)) data.catalogue = JSON.parse(readFileSync(cataloguePath, "utf8"));
  else { data.catalogue = null; data._missing.push("catalogue"); }
  return data;
}

/** Parse an ISO-ish date/datetime. Returns {ms, dateOnly, day} or null. */
export function parseDate(value) {
  if (!str(value)) return null;
  const v = value.trim();
  if (/^\d{4}$/.test(v)) return { ms: Date.UTC(+v, 0, 1), dateOnly: true, day: `${v}-01-01` };
  if (/^\d{4}-\d{2}$/.test(v)) {
    const [y, m] = v.split("-").map(Number);
    if (m < 1 || m > 12) return null;
    return { ms: Date.UTC(y, m - 1, 1), dateOnly: true, day: `${v}-01` };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const ms = Date.parse(`${v}T00:00:00Z`);
    // Reject rollovers like 2026-02-31.
    if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== v) return null;
    return { ms, dateOnly: true, day: v };
  }
  const ms = Date.parse(v);
  if (Number.isNaN(ms)) return null;
  return { ms, dateOnly: false, day: v.slice(0, 10) };
}

/** Events for a claim, oldest first. File order breaks ties, so a later
 *  append at the same timestamp wins — append-mostly data (§4.2). */
export function claimEvents(data, claimId) {
  return arr(data.events)
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e && e.claim_id === claimId)
    .sort((a, b) => {
      const am = parseDate(a.e.event_at)?.ms ?? Infinity;
      const bm = parseDate(b.e.event_at)?.ms ?? Infinity;
      return am - bm || a.i - b.i;
    })
    .map(({ e }) => e);
}

/** Derived current state (§4.5): latest track change per track, else
 *  unverified. There is no hand-edited current status anywhere. */
export function deriveClaimState(data, claimId) {
  const events = claimEvents(data, claimId);
  const tracks = {};
  for (const track of TRACKS) tracks[track] = { badge: "unverified", change: null, event: null };
  const challenges = {};
  let retracted = null;
  for (const event of events) {
    for (const change of arr(event.track_changes)) {
      if (TRACKS.includes(change?.track) && BADGES.includes(change?.to)) {
        tracks[change.track] = { badge: change.to, change, event };
      }
    }
    for (const r of arr(event.challenge_results)) {
      if (r?.challenge_id) challenges[r.challenge_id] = { result: r, event };
    }
    if (event.kind === "retraction") retracted = event;
  }
  return { events, tracks, challenges, retracted };
}

function isSecondarySource(source) {
  if (!source) return false;
  if (source.primary === false || source.is_primary === false || source.secondary === true) return true;
  const kind = String(source.kind || "").toLowerCase();
  return ["secondary", "news", "social", "podcast", "explainer", "coverage", "blog_summary"]
    .some((k) => kind.includes(k));
}

function isJournalSource(source) {
  if (!source) return false;
  const kind = String(source.kind || "").toLowerCase();
  return kind.includes("journal") || kind === "peer_review_record" || kind === "peer_review";
}

function findForbiddenKeys(value, path, out) {
  if (Array.isArray(value)) { value.forEach((v, i) => findForbiddenKeys(v, `${path}[${i}]`, out)); return; }
  if (!isObj(value)) return;
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(k)) out.push(`${path}.${k}`);
    findForbiddenKeys(v, `${path}.${k}`, out);
  }
}

/** Formal statement text may be nested (statement_view.formal.text) or flat
 *  (statement_view.formal_text). Return {text, repo, file, declaration, commit}
 *  with whatever is present, or null when there is no statement view at all. */
export function readStatementView(view) {
  if (!isObj(view)) return null;
  const formal = isObj(view.formal) ? view.formal : {};
  return {
    text: str(formal.text) || str(view.formal_text) || str(formal.statement_text),
    repository: str(formal.repository) || str(view.repository) || str(formal.repo),
    file: str(formal.file) || str(formal.file_path) || str(view.file) || str(view.file_path),
    declaration: str(formal.declaration) || str(formal.declaration_name) || str(view.declaration) || str(view.declaration_name),
    commit: str(formal.commit) || str(view.commit),
    url: str(formal.url) || str(view.formal_url) || str(view.url),
  };
}

/* ---- mathematical notation (§1.6) ---------------------------------------
 * All mathematical notation in prose is LaTeX: $...$ inline, $$...$$
 * display. This refuses the obvious plain-text forms and unbalanced
 * delimiters. It is a floor, not a proof — a lone unmarked variable in a
 * sentence is a reviewer's catch, which is why §9.4 checks the rendered
 * app as well.
 *
 * Exempt: formal code (formal_text, nested formal statement text), which
 * stays verbatim with its own Unicode; identifiers, URLs, commits,
 * declaration and file names, dates, and enum values. Proper names and
 * counts are not notation either, and none of the patterns below is broad
 * enough to refuse them. */
const NOTATION_EXEMPT_KEYS = new Set([
  "formal_text", "id", "url", "canonical_url", "primary_url", "formal_url",
  "primary_links", "pages", "registered_for", "fields", "secondary_fields",
  "repository", "commit", "declaration", "declaration_name", "file", "file_path",
  "path", "stored_file", "hash", "sha256", "color", "kind", "track", "to", "from",
  "result_class", "primary", "secondary", "proof_assistant", "family", "item",
  "result", "rights_basis", "media_type", "event_precision", "precision",
  "placed_by", "approved_by", "lab", "parent", "corrects", "supersedes",
  "dated", "date", "data_date", "valid_from", "timeline_from", "timeline_until",
  "source_date", "code",
]);
const UNICODE_MATH =
  /[\u0370-\u03FF\u2100-\u214F\u2190-\u21FF\u2200-\u22FF\u27E6-\u27EF\u00D7\u00F7\u00B1\u00B2\u00B3\u00B9\u2070-\u209F]/;
const PLAIN_TEXT_MATH = [
  [UNICODE_MATH, "Unicode mathematics"],
  [/\^/, "a caret exponent"],
  [/\bsqrt\s*\(/i, "sqrt()"],
  [/<=|>=|!=/, "a plain-text comparison"],
  [/\b\d+\/\d+\b/, "a digit-slash-digit fraction"],
  [/\babc\b/, "a bare abc"],
  [/\bp-adic\b/, "a bare p-adic"],
  [/\bL-functions?\b/, "a bare L-function"],
  [/(?:\b\d+\s*[<>]\s*[A-Za-z0-9]|\b[A-Za-z]\s*[<>]\s*[A-Za-z0-9(])/, "a plain-text inequality"],
  [/(?:\b[A-Za-z]\s*\+\s*[A-Za-z]\b|\b[A-Za-z]\s*=\s*[A-Za-z0-9])/, "a plain-text equation"],
  [/\b[A-Za-z]_[A-Za-z0-9]\b/, "a plain-text subscript"],
  [/\\[A-Za-z]+/, "a LaTeX command outside $...$ delimiters"],
];

/** Notation errors in one prose string, as plain messages (no path). */
export function notationErrors(value) {
  const errors = [];
  // A URL quoted inside prose is an identifier, not notation.
  const s = String(value).replace(/https?:\/\/\S+/g, " ");
  let outside = "", i = 0;
  while (i < s.length) {
    if (s[i] === "\\" && s[i + 1] === "$") { i += 2; continue; } // a literal dollar
    if (s[i] !== "$") { outside += s[i++]; continue; }
    const display = s[i + 1] === "$";
    const delim = display ? "$$" : "$";
    const start = i + delim.length;
    let end = -1;
    for (let j = start; j < s.length; j++) {
      if (s[j] === "\\") { j++; continue; }
      if (display ? s.startsWith("$$", j) : s[j] === "$") { end = j; break; }
    }
    if (end === -1) {
      errors.push(`unbalanced ${delim} delimiters in "${s.slice(i, i + 60)}"`);
      break;
    }
    const tex = s.slice(start, end);
    if (!tex.trim()) errors.push(`empty ${delim}...${delim} formula`);
    // LaTeX, not Unicode, inside the delimiters too: $\\pi$, never a pi character.
    else if (UNICODE_MATH.test(tex)) errors.push(`Unicode mathematics inside "${s.slice(i, end + delim.length)}"`);
    outside += " ";
    i = end + delim.length;
  }
  for (const [pattern, label] of PLAIN_TEXT_MATH) {
    const m = outside.match(pattern);
    if (m) {
      const at = Math.max(0, m.index - 25);
      errors.push(`${label} ("${m[0]}") in "...${outside.slice(at, m.index + m[0].length + 25).trim()}..."`);
    }
  }
  return errors;
}

function checkNotation(value, path, key, parentKey, err) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => checkNotation(v, `${path}[${i}]`, key, parentKey, err));
    return;
  }
  if (isObj(value)) {
    for (const [k, v] of Object.entries(value)) checkNotation(v, `${path}.${k}`, k, key, err);
    return;
  }
  if (typeof value !== "string") return;
  if (NOTATION_EXEMPT_KEYS.has(key) || /_id$/.test(key || "") || /_at$/.test(key || "") ||
      /_date$/.test(key || "")) return;
  if (parentKey === "formal" && (key === "text" || key === "statement_text")) return;
  if (key === "name" && /\.challenges\[\d+\]$/.test(path.replace(/\.name$/, ""))) return;
  for (const e of notationErrors(value)) {
    err(`${path}: ${e} — all mathematical notation is LaTeX ($...$ inline, $$...$$ display), ` +
        `formal code and identifiers excepted (§1.6, §7.4)`);
  }
}

// ---- editorial learning content (brief §9) -------------------------------
// Explainers describe the problem and why it matters; they never state or
// imply a check result, so status words are refused outright in their prose,
// as are percentages, scores and hype. Every target, glossary link and
// see-also must resolve. reviewed_by stays null until the owner reviews.
const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STATUS_WORDS_RE = /\b(pass(?:ed|es)?|verif(?:y|ied|ies)|prov(?:ed|en)|solv(?:ed|es)|settled?|peer[- ]reviewed|confirm(?:ed|s)?)\b/i;
const SCORE_RE = /%|\bper ?cent\b|\bscore[sd]?\b|\brank(?:ed|ing)?\b/i;
const HYPE_RE = /\b(breakthrough|revolutionary|game-changing|groundbreaking)\b|!/i;
export const disciplineSlug = (name) => String(name).toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function validateLearning(data, err) {
  const ex = arr(data.explainers), gl = arr(data.glossary);
  const glIds = new Set();
  for (const g of gl) {
    const w = `glossary "${g?.id}"`;
    if (!KEBAB_RE.test(g?.id || "")) err(`${w}: id must be stable kebab-case`);
    if (glIds.has(g.id)) err(`${w}: duplicate id`);
    glIds.add(g.id);
    for (const k of ["term", "short", "body"]) if (!str(g[k])) err(`${w}: ${k} is required`);
    if (g.kind !== "editorial") err(`${w}: kind must be "editorial"`);
    if (g.see_also != null && !Array.isArray(g.see_also)) err(`${w}: see_also must be an array`);
    if (g.aliases != null && !Array.isArray(g.aliases)) err(`${w}: aliases must be an array`);
    if (g.underline != null && typeof g.underline !== "boolean") err(`${w}: underline must be a boolean`);
    for (const t of [g.short, g.body]) if (SCORE_RE.test(t || "") || HYPE_RE.test(t || "")) err(`${w}: no percentages, scores or hype words`);
  }
  for (const g of gl) for (const id of arr(g.see_also)) if (!glIds.has(id)) err(`glossary "${g.id}": see_also "${id}" does not resolve`);

  const claimIds = new Set(arr(data.claims).map((c) => c.id));
  const collectionIds = new Set(arr(data.collections).map((c) => c.id));
  const fams = arr(data.catalogue?.openai?.families);
  const familyIds = new Set(fams.map((f) => f.id));
  const disciplines = new Set(fams.map((f) => disciplineSlug(f.discipline)));
  const exIds = new Set(), targets = new Set();
  for (const e of ex) {
    const w = `explainer "${e?.id}"`;
    if (!KEBAB_RE.test(e?.id || "")) err(`${w}: id must be stable kebab-case`);
    if (exIds.has(e.id)) err(`${w}: duplicate id`);
    exIds.add(e.id);
    const t = e.target || {};
    const pool = { claim: claimIds, family: familyIds, collection: collectionIds, discipline: disciplines }[t.kind];
    if (!pool) err(`${w}: target.kind must be claim, family, collection or discipline`);
    else if (!pool.has(t.id)) err(`${w}: target ${t.kind} "${t.id}" does not resolve`);
    const key = `${t.kind}:${t.id}`;
    if (targets.has(key)) err(`${w}: a second explainer for ${key}`);
    targets.add(key);
    if (!str(e.headline)) err(`${w}: headline is required`);
    if (!arr(e.why_it_matters).length || !arr(e.why_it_matters).every(str)) err(`${w}: why_it_matters needs at least one paragraph`);
    if (e.kind !== "editorial") err(`${w}: kind must be "editorial" — explainers are never evidence`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.written_at || "")) err(`${w}: written_at must be a date`);
    if (e.reviewed_by !== null && !str(e.reviewed_by)) err(`${w}: reviewed_by is null until the owner reviews it`);
    for (const id of arr(e.glossary_terms)) if (!glIds.has(id)) err(`${w}: glossary term "${id}" does not resolve`);
    for (const r of arr(e.further_reading)) if (!str(r?.label) || !/^https:\/\//.test(r?.url || "")) err(`${w}: further_reading needs a label and an https url`);
    if (e.lean_peek != null) {
      const ft = t.kind === "claim" ? arr(data.claims).find((c) => c.id === t.id)?.statement_view?.formal_text : null;
      if (!ft) err(`${w}: lean_peek needs a claim target with pinned formal_text`);
      for (const [i, l] of arr(e.lean_peek).entries()) {
        if (!str(l?.code) || !str(l?.note)) err(`${w}: lean_peek[${i}] needs code and note`);
        else if (ft && !ft.includes(l.code)) err(`${w}: lean_peek[${i}] code is not verbatim from the pinned formal statement`);
        else if (STATUS_WORDS_RE.test(String(l.note).replace(/\$[^$]*\$/g, " "))) err(`${w}: lean_peek[${i}] note may not state a check result`);
      }
    }
    for (const p of [e.headline, ...arr(e.why_it_matters)]) {
      const text = String(p || "").replace(/\$[^$]*\$/g, " ");
      const m = text.match(STATUS_WORDS_RE);
      if (m) err(`${w}: status word "${m[0]}" — explainers never state or imply a check result (brief §3.6)`);
      if (SCORE_RE.test(text)) err(`${w}: no percentages, scores or rankings`);
      if (HYPE_RE.test(text)) err(`${w}: no hype words or exclamation marks`);
    }
  }
}

// ---- catalogue snapshot (schema v2; DESIGN.md migration rules) -----------
// Catalogue families are a distinct record kind, never fake claims: no
// badges, glyph, geography, settlement, statement view, or family verdict.
// Counts must reconcile against the records themselves, the exact
// formalized-manuscript count stays unknown while Lean-doc coverage is
// 38/253, every mapping carries its basis, the catalogue is a labelled
// snapshot (directory dates never feed an event date), and pending or
// quarantine candidates never ship in it. Verbatim lab text (abstracts,
// CONTENTS/overview forms) is exempt from the prose notation rule and is
// labelled lab's wording in meta.field_labels; no derived *_tex fields
// exist yet, and no catalogue hero images ship (abstract text + pinned
// links only; existing promoted-claim heroes keep the evidence rules).
function validateCatalogue(data, err) {
  const cat = data.catalogue;
  if (!cat) { err("data/catalogue.json is missing (schema v2 catalogue snapshot)"); return; }
  if (cat.other != null) err("catalogue: the pending/quarantine `other` lane may not ship");
  const meta = cat.meta || {}, o = cat.openai || {}, alp = cat.alpoge_collection || {};
  const families = arr(o.families), manuscripts = arr(o.manuscripts);
  const challenges = arr(o.challenges_pool_all_known), graph = cat.graph || {};
  const nodes = arr(graph.nodes), edges = arr(graph.edges);
  const eq = (label, got, want) => { if (got !== want) err(`catalogue ${label}: ${got}, expected ${want}`); };
  const count = (list, fn) => list.filter(fn).length;

  // No pending candidates / quarantine verdicts / wrong-case URLs shipped.
  const shipped = JSON.stringify(cat);
  for (const banned of ["2601.07421", "Seed-Prover", "AlphaProof Nexus", "Nexus OEIS",
      "Formal Papers", "Aristotle IMO", "Erdős #728", "Erdos #728", "erdos-728",
      "prepared_not_published"]) {
    if (shipped.includes(banned)) err(`catalogue: banned pending/quarantine or stale text "${banned}" ships`);
  }
  // Any Alpöge slug other than the exact lowercase canonical is refused,
  // whatever its casing or spelling.
  const canonicalAlpogeSlug = "alpoge-anon-claude";
  const checkAlpogeSlugs = (label, value) => {
    for (const m of JSON.stringify(value ?? []).matchAll(/alpoge-anon-[A-Za-z]+/g)) {
      if (m[0] !== canonicalAlpogeSlug) {
        err(`${label}: non-canonical Alpöge URL slug "${m[0]}" (canonical is ${canonicalAlpogeSlug})`);
      }
    }
  };
  checkAlpogeSlugs("catalogue", cat);
  for (const name of ["sources", "collections", "actors", "claims", "events"]) {
    checkAlpogeSlugs(name, data[name]);
  }

  // Snapshot, coverage, and the refused formalized count.
  if (meta.snapshot?.timeline_scrubbed !== false || !str(meta.snapshot?.label)) {
    err("catalogue meta: a labelled snapshot with timeline_scrubbed:false is required");
  }
  eq("coverage.lean_docs_listed", meta.coverage?.lean_docs_listed, 253);
  eq("coverage.lean_docs_fetched", meta.coverage?.lean_docs_fetched, 38);
  eq("coverage.lean_docs_unfetched", meta.coverage?.lean_docs_unfetched, 215);
  if (meta.coverage?.exact_formalized_manuscript_count !== null) {
    err("catalogue: exact formalized-manuscript count is unknown at 38/253 Lean docs and must stay null");
  }
  for (const f of ["title_verbatim_contents", "description_verbatim_contents",
      "title_tex_verbatim_overview", "summary_tex_verbatim_overview", "abstract_verbatim_contents"]) {
    if (!/not a tracker verdict/.test(meta.field_labels?.[f] || "")) {
      err(`catalogue meta.field_labels.${f}: lab-wording label required`);
    }
  }
  const walk = (v, key, path) => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, key, `${path}[${i}]`));
    if (isObj(v)) return Object.entries(v).forEach(([k, x]) => {
      if (FORBIDDEN_KEYS.has(k)) err(`catalogue ${path}.${k}: no merged verdict/percentage field`);
      if (/formalized.*(count|percent|total)/i.test(k) && k !== "exact_formalized_manuscript_count"
          && !k.endsWith("_note")) err(`catalogue ${path}.${k}: no formalized count while doc coverage < 253/253`);
      if (/hero/i.test(k)) err(`catalogue ${path}.${k}: no catalogue hero images (abstract text + pinned links)`);
      walk(x, k, `${path}.${k}`);
    });
    if (typeof v === "string" && v.includes("42%") && !v.includes("not encoded")
        && !/verbatim/.test(key || "")) {
      err(`catalogue ${path}: "~42%" may appear only as a not-encoded caveat or verbatim source text`);
    }
  };
  walk(cat, null, "catalogue");

  // Reconciliation against the records, not just the meta claims.
  eq("families", families.length, 380); eq("manuscripts", manuscripts.length, 752);
  eq("meta.counts.openai_families", meta.counts?.openai_families, families.length);
  eq("meta.counts.openai_manuscripts", meta.counts?.openai_manuscripts_in_those_families, manuscripts.length);
  eq("families with Lean doc", count(families, (f) => f.formal_artifact_doc_exists), 253);
  eq("families without Lean doc", count(families, (f) => !f.formal_artifact_doc_exists), 127);
  eq("meta.counts.families_with_lean_doc", meta.counts?.families_with_lean_doc, 253);
  eq("meta.counts.families_without_lean_doc", meta.counts?.families_without_lean_doc, 127);
  eq("manuscripts in Lean-doc families", count(manuscripts, (m) => m.family_has_lean_doc), 515);
  eq("manuscripts in no-Lean-doc families", count(manuscripts, (m) => !m.family_has_lean_doc), 237);
  // Formal-scope tallies move as the weekly lean/docs backfill lands
  // (215/300 at the 2026-12-17 audit; 234/281 after the 2026-12-30 batch:
  // 19 manuscripts gained doc evidence). The cross-checks below still
  // require the manuscripts and the meta mirror to agree exactly.
  for (const [scope, n] of [["evidence_listed", 234], ["unverified_doc_not_fetched", 281],
      ["no_lean_doc_listed_for_family", 237]]) {
    eq(`manuscript formal_scope ${scope}`, count(manuscripts, (m) => m.formal_scope === scope), n);
    eq(`meta manuscript_formal_scope.${scope}`, meta.counts?.manuscript_formal_scope?.[scope], n);
  }
  const disciplines = {};
  for (const f of families) disciplines[f.discipline] = (disciplines[f.discipline] || 0) + 1;
  eq("disciplines", Object.keys(disciplines).length, 17);
  if (JSON.stringify(disciplines) !== JSON.stringify(Object.fromEntries(
      Object.keys(disciplines).map((d) => [d, meta.counts?.disciplines?.[d]])))) {
    err("catalogue: discipline counts do not reconcile with meta.counts.disciplines");
  }
  const numbers = new Set(families.map((f) => f.family_number));
  const missing = Array.from({ length: 385 }, (_, i) => String(i + 1).padStart(3, "0"))
    .filter((n) => !numbers.has(n));
  if (JSON.stringify(missing) !== JSON.stringify(["045", "061", "070", "123", "163"])) {
    err(`catalogue: missing family numbers are ${missing.join(",")}, expected 045,061,070,123,163`);
  }
  eq("known comparator configs", challenges.length, 458);
  eq("challenges exact-mapped", count(challenges, (c) => c.family_id_mapped), 86);
  eq("challenges unmapped pool", count(challenges, (c) => !c.family_id_mapped), 372);
  eq("unmapped receipts", arr(o.unmapped_receipts).length, 12);
  eq("releases_history", arr(o.releases_history).length, 8);
  if (o.peer_review_scope?.status !== "Unverified" || !str(o.peer_review_scope?.scope)) {
    err("catalogue: peer review stays Unverified with its search scope, never 'none exists'");
  }

  const familyById = new Map(families.map((f) => [f.id, f]));
  const manuscriptIds = new Set(manuscripts.map((m) => m.id));
  const claimIds = new Set(arr(data.claims).map((c) => c.id));
  if (familyById.size !== families.length) err("catalogue: duplicate family ids");
  if (manuscriptIds.size !== manuscripts.length) err("catalogue: duplicate manuscript ids");
  let mappedReceipts = 0, sutherlandFamilies = 0;
  for (const f of families) {
    const w = `catalogue family ${f.family_number}`;
    if (f.record_kind !== "catalogue_family") err(`${w}: record_kind must be catalogue_family`);
    if (f.checker_progress?.family_verdict !== null) {
      err(`${w}: family_verdict must stay null — checker records cover named challenges only`);
    }
    for (const k of ["node_glyph", "position", "settlement_requirements", "statement_view",
        "formal_check", "statement_match", "peer_review", "event_at", "released_at"]) {
      if (k in f) err(`${w}: catalogue families may not carry claim field "${k}"`);
    }
    for (const t of ["released", "formal_exists", "independently_checked", "statement_match",
        "peer_review", "human_proof"]) {
      if (f.tracks_display?.[t] == null) err(`${w}: tracks_display.${t} is required, kept separate`);
    }
    if (f.formal?.lean_doc_exists !== f.formal_artifact_doc_exists) err(`${w}: Lean-doc flags disagree`);
    for (const id of arr(f.manuscript_ids)) if (!manuscriptIds.has(id)) err(`${w}: manuscript "${id}" does not resolve`);
    for (const id of arr(f.promoted_claim_ids)) if (!claimIds.has(id)) err(`${w}: promoted claim "${id}" does not resolve`);
    if (arr(f.checker_progress?.sutherland_pages).length) sutherlandFamilies++;
    for (const p of arr(f.checker_progress?.sutherland_pages)) {
      if (!str(p.commit_checked) || !str(p.page_date_utc) || !str(p.caveat) || !str(p.whole_build) || !str(p.url)) {
        err(`${w} Sutherland page ${p.page}: commit, date, scope caveat, whole-build state and URL are required`);
      }
    }
    for (const r of arr(f.checker_progress?.isitsolved_receipts)) {
      mappedReceipts++;
      if (!str(r.mapping_basis)) err(`${w} receipt ${r.receipt_id}: mapping_basis is required`);
    }
  }
  eq("families with Sutherland pages", sutherlandFamilies, 5);
  eq("mapped isitsolved receipt records", mappedReceipts, 7);
  eq("challenges with Sutherland records", count(challenges, (c) => arr(c.checker_records).length), 30);
  if (JSON.stringify(o.checker_counts?.sutherland_families) !== "[381,382,383,384,385]") {
    err("catalogue: Sutherland scope is families 381-385 only");
  }
  const famText = (n) => JSON.stringify(families.find((f) => f.family_number === n) || {});
  if (!/OOM/.test(famText("382")) || !/no leanchecker --fresh row/.test(famText("382"))) {
    err("catalogue family 382: Schanuel --fresh OOM and Leopoldt no-fresh-row caveats must travel");
  }
  if (!/interruption/.test(famText("383"))) err("catalogue family 383: Zilber-Pink 7h interruption must travel");
  for (const m of manuscripts) {
    if (!familyById.has(m.family_id)) err(`catalogue manuscript ${m.id}: family does not resolve`);
    if (!str(m.abstract_verbatim_contents) || !str(m.manuscript_url_pinned)?.includes(meta.openai_commit)) {
      err(`catalogue manuscript ${m.id}: abstract text and a commit-pinned link are required`);
    }
    if ("event_at" in m || "released_at" in m) {
      err(`catalogue manuscript ${m.id}: directory date may not feed an event/release date`);
    }
  }
  for (const c of challenges) {
    if (c.family_id_mapped) {
      if (!familyById.has(c.family_id_mapped)) err(`catalogue challenge ${c.name}: mapped family does not resolve`);
      if (!str(c.mapping_basis)) err(`catalogue challenge ${c.name}: mapping_basis is required`);
    } else if (c.mapping_basis != null) {
      err(`catalogue challenge ${c.name}: unmapped pool records carry no mapping basis`);
    }
    for (const r of arr(c.checker_records)) {
      if (!str(r.commit_checked) || !str(r.page_date_utc) || !str(r.scope_note) || !str(r.url)) {
        err(`catalogue challenge ${c.name}: checker record needs commit, date, scope and URL`);
      }
    }
  }

  // Promoted overlays: distinct claims inside broader families, no double
  // count; Beal/FLT is family 385 only.
  const overlays = arr(cat.promoted_overlays);
  const want = { "openai-schanuel-2026": "382", "openai-abc-2026": "383",
                 "openai-extended-riemann-2026": "384" };
  eq("promoted overlays", overlays.length, 3);
  for (const ov of overlays) {
    if (want[ov.claim_id] !== ov.family_number || !claimIds.has(ov.claim_id) || !str(ov.basis)) {
      err(`catalogue overlay ${ov.claim_id}: expected family ${want[ov.claim_id]} with a basis`);
    }
    if (!arr(familyById.get(ov.family_id)?.promoted_claim_ids).includes(ov.claim_id)) {
      err(`catalogue overlay ${ov.claim_id}: family record does not link back`);
    }
  }
  if (arr(familyById.get("openai-family-385")?.promoted_claim_ids).length) {
    err("catalogue family 385: Beal/FLT has no promoted parent claim");
  }

  // Alpöge collection detail.
  eq("Alpöge published statements", arr(alp.published_statements).length, 41);
  eq("Alpöge further listed", arr(alp.further_theorems).length, 62);
  eq("Alpöge further standalone", count(arr(alp.further_theorems), (x) => x.standalone_statement), 60);
  eq("Alpöge target theorems", alp.counts?.target_theorems_reported, 59);
  if (!/not an Anthropic lab entry/.test(alp.authorship_label || "")) {
    err("catalogue Alpöge: authorship label must say it is not an Anthropic lab entry");
  }

  // Graph C data: sourced edge kinds only, deterministic seeds.
  eq("graph nodes", nodes.length, 400);
  eq("graph discipline hubs", count(nodes, (n) => n.kind === "discipline_hub"), 17);
  eq("graph catalogue families", count(nodes, (n) => n.kind === "catalogue_family"), 380);
  eq("graph content nodes", count(nodes, (n) => n.kind !== "discipline_hub"), 383);
  eq("graph meta content_nodes", graph.meta?.counts?.content_nodes, 383);
  eq("graph edges", edges.length, 1228);
  const EDGE_KINDS = { discipline_in_source_catalogue: 380, manuscript_in_family: 752,
    challenge_exact_mapped: 86, named_in_history_heading: 7, discipline_cluster_assignment: 3 };
  for (const [k, n] of Object.entries(EDGE_KINDS)) eq(`graph edges ${k}`, count(edges, (e) => e.kind === k), n);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  if (nodeById.size !== nodes.length) err("catalogue graph: duplicate node ids");
  const endpoints = new Set([...nodeById.keys(), ...manuscriptIds,
    ...challenges.map((c) => c.id), ...arr(o.releases_history).map((r) => r.id)]);
  for (const e of edges) {
    if (!(e.kind in EDGE_KINDS)) err(`catalogue graph: unsourced edge kind "${e.kind}"`);
    if (!endpoints.has(e.from) || !endpoints.has(e.to)) err(`catalogue graph: edge ${e.from} -> ${e.to} does not resolve`);
    if ((e.kind === "challenge_exact_mapped" || e.kind === "discipline_cluster_assignment") && !str(e.basis)) {
      err(`catalogue graph: ${e.kind} edge ${e.from} needs its basis`);
    }
  }
  const hubByLabel = Object.fromEntries(nodes.filter((n) => n.kind === "discipline_hub").map((n) => [n.label, n]));
  for (const n of nodes) {
    if (n.kind === "discipline_hub") continue;
    const hub = hubByLabel[n.discipline];
    if (!hub) { err(`catalogue graph node ${n.id}: discipline "${n.discipline}" has no hub`); continue; }
    const h = parseInt(createHash("sha256").update(n.id).digest("hex").slice(0, 8), 16);
    const a = (h % 6283) / 1000, r = 25 + (Math.floor(h / 6283) % 70);
    const wantSeed = { x: Math.round((hub.seed.x + r * Math.cos(a)) * 100) / 100,
      y: Math.round((hub.seed.y + r * Math.sin(a)) * 100) / 100, z: (h % 121) - 60 };
    if (n.seed?.x !== wantSeed.x || n.seed?.y !== wantSeed.y || n.seed?.z !== wantSeed.z) {
      err(`catalogue graph node ${n.id}: seed is not the deterministic sha256(stable id) seed`);
    }
    if (n.kind === "catalogue_family") {
      const f = familyById.get(n.id);
      if (!f || n.lean_doc !== f.formal_artifact_doc_exists || n.formal_waiting !== !n.lean_doc) {
        err(`catalogue graph node ${n.id}: Lean-doc/formal-waiting flags disagree with the family record`);
      }
    }
  }
  const aac = nodeById.get("alpoge-anonymous-claude-2026"), etp = nodeById.get("equational-theories-2025");
  if (aac?.kind !== "collection" || aac?.counts?.published_statements !== 41 || aac?.lean_doc !== null) {
    err("catalogue graph: explicit Alpöge collection node (41 statements, no Lean-doc claim) is required");
  }
  if (etp?.kind !== "promoted_claim" || etp?.formal_evidence !== "formal_partial" || etp?.lean_doc !== null) {
    err("catalogue graph: explicit ETP node, formal partial, is required");
  }
}


export function validateData(data, { now = Date.now() } = {}) {
  const errors = [];
  const warnings = [];
  const err = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);

  for (const name of arr(data._missing)) {
    if (CORE.includes(name) || name === "meta") err(`data/${name}.json is missing`);
    else warn(`data/${name}.json is missing; treating it as empty`);
  }

  // ---- meta -------------------------------------------------------------
  const meta = data.meta;
  if (meta) {
    if (meta.schema_version == null) err("meta.json: schema_version is required");
    for (const k of ["generated_at", "last_successful_check", "data_date"]) {
      if (meta[k] != null && !parseDate(meta[k])) err(`meta.json: ${k} "${meta[k]}" does not parse as a date`);
    }
    if (!str(meta.data_date) && !str(meta.generated_at)) {
      err("meta.json: data_date (or generated_at) is required so stale data never poses as today (§5.2)");
    }
  }

  // Metadata counts must equal the payload they describe (audit F11, 2026-12-21):
  // graph content nodes are counted from the graph itself, never hand-maintained.
  if (meta && data.catalogue?.graph?.nodes) {
    const content = data.catalogue.graph.nodes.filter((n) => n.kind !== "discipline_hub").length;
    if (meta.counts?.graph_content_nodes !== content)
      err(`meta.counts.graph_content_nodes ${meta.counts?.graph_content_nodes} != graph content nodes ${content}`);
    if (data.catalogue.meta?.counts?.graph_content_nodes !== content)
      err(`catalogue meta graph_content_nodes ${data.catalogue.meta?.counts?.graph_content_nodes} != graph content nodes ${content}`);
    if (data.catalogue.meta?.counts?.shipped_claims_unchanged !== arr(data.claims).length)
      err(`catalogue meta shipped_claims_unchanged ${data.catalogue.meta?.counts?.shipped_claims_unchanged} != claims ${arr(data.claims).length}`);
  }

  // ---- collections: ids -------------------------------------------------
  const byId = {};
  for (const name of COLLECTIONS) {
    byId[name] = new Map();
    for (const [i, item] of arr(data[name]).entries()) {
      if (!isObj(item)) { err(`${name}[${i}]: not an object`); continue; }
      if (!str(item.id)) { err(`${name}[${i}]: missing id`); continue; }
      if (!ID_RE.test(item.id)) err(`${name} "${item.id}": id is not a stable identifier`);
      if (byId[name].has(item.id)) err(`${name}: duplicate id "${item.id}"`);
      byId[name].set(item.id, item);
    }
  }
  const fields = byId.fields, claims = byId.claims, events = byId.events;
  const sources = byId.sources, actors = byId.actors, releases = byId.releases;
  const landmarks = byId.landmarks;

  const ref = (map, id, where, what) => {
    if (id == null) return null;
    if (!map.has(id)) { err(`${where}: ${what} "${id}" does not resolve`); return null; }
    return map.get(id);
  };
  const checkDate = (value, where, { futureToleranceMs = 48 * 3600e3 } = {}) => {
    if (value == null) return null;
    const p = parseDate(value);
    if (!p) { err(`${where}: "${value}" does not parse as a date`); return null; }
    if (p.ms > now + futureToleranceMs) err(`${where}: "${value}" is in the future`);
    return p;
  };
  const checkUrl = (url, where) => {
    if (url == null) return;
    if (!/^https?:\/\/\S+$/.test(String(url))) err(`${where}: "${url}" is not an http(s) URL`);
  };

  // ---- fields (territories) ---------------------------------------------
  for (const f of fields.values()) {
    const w = `fields "${f.id}"`;
    if (!str(f.name)) err(`${w}: name is required`);
    if (!Array.isArray(f.polygon) || f.polygon.length < 3) err(`${w}: polygon needs at least 3 [x,y] points`);
    else for (const [i, p] of f.polygon.entries()) {
      if (!Array.isArray(p) || p.length < 2 || !p.slice(0, 2).every(Number.isFinite)) {
        err(`${w}: polygon[${i}] is not a numeric [x,y] point`);
      }
    }
    if (f.parent != null) ref(fields, f.parent, w, "parent field");
  }

  // ---- sources ----------------------------------------------------------
  for (const s of sources.values()) {
    const w = `sources "${s.id}"`;
    if (!str(s.kind)) err(`${w}: kind is required`);
    if (!str(s.url)) err(`${w}: url is required (a registered source must be reachable)`); else checkUrl(s.url, w);
    if (s.actor_id != null) ref(actors, s.actor_id, w, "actor_id");
    for (const id of arr(s.registered_for)) {
      if (!claims.has(id) && !landmarks.has(id) && !byId.collections.has(id)) err(`${w}: registered_for "${id}" does not resolve to a claim or landmark`);
    }
  }

  // ---- actors -----------------------------------------------------------
  for (const a of actors.values()) {
    const w = `actors "${a.id}"`;
    if (!str(a.name)) err(`${w}: name is required`);
    for (const [i, r] of arr(a.relationships).entries()) {
      const rw = `${w} relationships[${i}]`;
      if (!RELATIONSHIP_KINDS.includes(r?.kind)) err(`${rw}: kind "${r?.kind}" is not in the relationship vocabulary (§4.6)`);
      if (r?.to != null && !actors.has(r.to)) err(`${rw}: "to" actor "${r.to}" does not resolve`);
      // §4.6: relationships are themselves sourced. An explicit "no
      // relationship found in sources checked" note is the honest form for
      // none_known when there is no single source to cite.
      if (r?.source_id != null) ref(sources, r.source_id, rw, "source_id");
      else if (!str(r?.note)) err(`${rw}: a relationship needs a source_id or an explicit note saying what was checked (§4.6)`);
    }
    // §4.6: a checker profile never claims checks of its own; what they
    // checked is derived from events.
    for (const k of ["checks", "checked_claims", "check_history"]) {
      if (arr(a[k]).length) err(`${w}: "${k}" must not be stored on a profile — checks are derived from events (§4.6)`);
    }
  }

  // ---- releases ---------------------------------------------------------
  for (const r of releases.values()) {
    const w = `releases "${r.id}"`;
    if (!str(r.title) && !str(r.name)) err(`${w}: title is required`);
    if (!str(r.source_id)) err(`${w}: a release grouping needs a primary source_id — sharing a lab or month cannot establish one (§4.7)`);
    else {
      const s = ref(sources, r.source_id, w, "source_id");
      if (s && isSecondarySource(s)) err(`${w}: release established by secondary source "${r.source_id}" (§1.3)`);
    }
    checkDate(r.event_at ?? r.released_at ?? r.date, `${w} event date`);
  }

  // ---- landmarks (§4.12) ------------------------------------------------
  for (const l of landmarks.values()) {
    const w = `landmarks "${l.id}"`;
    if (!str(l.name) && !str(l.title)) err(`${w}: name is required`);
    if (!str(l.statement_summary) && !str(l.summary)) err(`${w}: a plain statement summary is required`);
    if (!str(l.source_id)) err(`${w}: a primary or authoritative reference source_id is required`);
    else ref(sources, l.source_id, w, "source_id");
    const checked = l.status_checked_at ?? l.status_check_date ?? l.checked_at;
    if (!str(checked)) err(`${w}: the date its open status was checked is required (§4.12)`);
    else checkDate(checked, `${w} status check date`);
    if (!isObj(l.position) || !Number.isFinite(l.position.x) || !Number.isFinite(l.position.y)) {
      err(`${w}: hand-placed position {x,y} is required`);
    }
    for (const id of arr(l.fields)) ref(fields, id, w, "field");
    checkDate(l.timeline_from, `${w} timeline_from`);
    checkDate(l.timeline_until, `${w} timeline_until`);
    // No badges, no lag, no settlement box, no hype fields.
    for (const k of ["tracks", "track_changes", "badges", "formal_check", "statement_match",
                     "peer_review", "settlement_requirements", "verification_lag", "lag",
                     "bounty", "expected_date", "target_ranking"]) {
      if (l[k] != null) err(`${w}: landmarks carry no "${k}" — they are a reference layer, not claims (§4.12)`);
    }
  }

  // ---- claims -----------------------------------------------------------
  for (const c of claims.values()) {
    const w = `claims "${c.id}"`;
    if (!str(c.title)) err(`${w}: title is required`);
    if (!str(c.claim_summary)) err(`${w}: claim_summary is required`);
    if (!str(c.lab) && !str(c.lab_id)) err(`${w}: lab (or lab_id) is required`);
    if (c.lab_id != null) ref(actors, c.lab_id, w, "lab_id");
    if (!RESULT_CLASSES.includes(c.result_class)) {
      err(`${w}: result_class "${c.result_class}" is not one of ${RESULT_CLASSES.join(", ")} (there is no benchmark class, §3.2)`);
    }
    // Competition entries are never encoded as research to appear under the
    // default toggle (§7.4).
    if ((c.competition === true || c.is_competition === true || str(c.competition_name)) &&
        c.result_class !== "competition_landmark") {
      err(`${w}: marked as a competition result but result_class is "${c.result_class}" (§2.3, §7.4)`);
    }
    const role = c.ai_role;
    if (!isObj(role) || !AI_ROLES.includes(role.primary)) {
      err(`${w}: ai_role.primary "${role?.primary}" is not in the §2.2 taxonomy`);
    } else {
      if (role.primary === "benchmark") err(`${w}: benchmark results are not claim entries (§1.4, §2.2)`);
      for (const s of arr(role.secondary)) {
        if (!AI_ROLES.includes(s)) err(`${w}: ai_role.secondary "${s}" is not in the §2.2 taxonomy`);
      }
      if (role.source_id != null) ref(sources, role.source_id, `${w} ai_role`, "source_id");
      else if (role.primary !== "unclassified") err(`${w}: ai_role needs the primary source that describes what the AI did (§2.2)`);
      if (role.primary === "unclassified") warn(`${w}: AI role is unclassified — §2.2 quarantines these for editorial review rather than guessing`);
    }
    if (!arr(c.fields).length) err(`${w}: at least one primary field is required for placement`);
    for (const id of arr(c.fields)) ref(fields, id, w, "field");
    for (const id of arr(c.secondary_fields)) {
      // Subfields may be tags before they earn a territory (§6.1), so an
      // unresolved secondary field is a warning, not a refusal.
      if (!fields.has(id)) warn(`${w}: secondary field "${id}" has no territory (tag only, §6.1)`);
    }
    if (!isObj(c.position) || !Number.isFinite(c.position.x) || !Number.isFinite(c.position.y)) {
      err(`${w}: hand-placed position {x,y} is required (§6.2)`);
    }
    if (c.release_id != null) ref(releases, c.release_id, w, "release_id");
    if (c.targets_landmark_id != null) ref(landmarks, c.targets_landmark_id, w, "targets_landmark_id");

    const challengeIds = new Set();
    for (const [i, ch] of arr(c.challenges).entries()) {
      if (!str(ch?.id) || !str(ch?.name)) err(`${w} challenges[${i}]: id and name are required`);
      else if (challengeIds.has(ch.id)) err(`${w}: duplicate challenge id "${ch.id}"`);
      else challengeIds.add(ch.id);
    }
    for (const [i, r] of arr(c.resources).entries()) {
      const rw = `${w} resources[${i}]`;
      if (r?.kind != null && !RESOURCE_KINDS.includes(r.kind)) warn(`${rw}: kind "${r.kind}" is outside the §4.3 vocabulary`);
      if (!str(r?.url)) err(`${rw}: url is required`); else checkUrl(r.url, rw);
      if (!str(r?.label)) err(`${rw}: label is required`);
    }

    // Statement view: displayed formal text must be commit-pinned (§4.10).
    const views = [];
    if (c.statement_view != null) views.push([`${w} statement_view`, c.statement_view]);
    for (const ch of arr(c.challenges)) {
      if (ch?.statement_view != null) views.push([`${w} challenge "${ch.id}" statement_view`, ch.statement_view]);
    }
    for (const [vw, view] of views) {
      const v = readStatementView(view);
      if (!v) { err(`${vw}: not an object`); continue; }
      if (v.text) {
        for (const [k, label] of [["repository", "repository"], ["file", "file"],
                                  ["declaration", "declaration"], ["commit", "exact commit"]]) {
          if (!v[k]) err(`${vw}: displayed formal text needs a ${label} — the commit pin is mandatory (§4.10)`);
        }
        if (v.commit && !COMMIT_RE.test(v.commit)) err(`${vw}: commit "${v.commit}" does not look like a copied commit hash`);
      }
    }
  }

  // ---- events -----------------------------------------------------------
  for (const e of events.values()) {
    const w = `events "${e.id}"`;
    const claim = e.claim_id != null ? ref(claims, e.claim_id, w, "claim_id") : null;
    if (e.claim_id == null) err(`${w}: claim_id is required`);
    if (!EVENT_KINDS.includes(e.kind)) err(`${w}: kind "${e.kind}" is not in the §4.4 vocabulary`);
    if (!str(e.summary)) err(`${w}: summary is required`);
    if (str(e.summary) && e.summary.length > 400) warn(`${w}: summary is ${e.summary.length} chars — long account belongs in detail (§7.4)`);

    if (!PRECISIONS.includes(e.event_precision)) {
      err(`${w}: event_precision "${e.event_precision}" is required and must be one of ${PRECISIONS.join(", ")} (§5.1)`);
    }
    if (e.event_precision === "unknown") err(`${w}: an event with an unknown date stays in quarantine, not on the map (§5.1)`);
    const at = checkDate(e.event_at, `${w} event_at`);
    if (e.event_at == null) err(`${w}: event_at is required`);
    const found = checkDate(e.found_at, `${w} found_at`);
    checkDate(e.published_at, `${w} published_at`);
    if (at && found) {
      // Date-only values compare by calendar day: a claim released at 17:28Z
      // and found "that day" is not found before it happened.
      const before = (at.dateOnly || found.dateOnly) ? found.day < at.day : found.ms < at.ms;
      if (before && !str(e.event_date_note) && !str(e.date_note)) {
        err(`${w}: found_at (${e.found_at}) is before event_at (${e.event_at}) with no note explaining it (§7.4)`);
      }
    }
    if (e.commit != null && !COMMIT_RE.test(String(e.commit))) {
      err(`${w}: commit "${e.commit}" does not look like a hash copied from the source (§7.4)`);
    }
    if (e.actor_id != null) ref(actors, e.actor_id, w, "actor_id");
    if (e.supersedes != null) ref(events, e.supersedes, w, "supersedes");
    if (e.corrects != null) ref(events, e.corrects, w, "corrects");

    const changes = arr(e.track_changes);
    let source = null;
    if (e.source_id != null) source = ref(sources, e.source_id, w, "source_id");
    if (changes.length && !str(e.source_id)) {
      err(`${w}: a track change needs a registered primary source_id (§7.4)`);
    }
    if (changes.length && source && isSecondarySource(source)) {
      err(`${w}: secondary source "${e.source_id}" cannot carry a track change — news points, it never changes a verdict (§1.3)`);
    }
    // An evidence artifact is never itself the source of a verdict (§1.3).
    if (changes.length && e.source_id != null && byId.evidence.has(e.source_id)) {
      err(`${w}: evidence artifact "${e.source_id}" cannot be the source of a track change (§1.3, §4.11)`);
    }

    for (const [i, ch] of changes.entries()) {
      const cw = `${w} track_changes[${i}]`;
      if (!TRACKS.includes(ch?.track)) { err(`${cw}: track "${ch?.track}" is not one of ${TRACKS.join(", ")}`); continue; }
      if (!BADGES.includes(ch?.to)) { err(`${cw}: badge "${ch?.to}" is not one of the five (§4.5)`); continue; }
      if (ch.to === "partial" && !str(ch.gap)) {
        err(`${cw}: partial ${ch.track} without a one-line gap (§4.5)`);
      }
      if (str(ch.gap) && ch.gap.length > 400) warn(`${cw}: gap is ${ch.gap.length} chars — a gap that needs a paragraph belongs in detail (§7.4)`);
      if (ch.to === "disputed") {
        const positions = arr(ch.positions).length ? arr(ch.positions)
          : arr(e.positions).length ? arr(e.positions) : arr(e.dispute_positions);
        const sourced = positions.filter((p) => str(p?.source_id) && sources.has(p.source_id));
        if (positions.length < 2) err(`${cw}: disputed requires at least two positions, shown side by side (§4.5)`);
        else if (sourced.length < 2) err(`${cw}: disputed positions must each cite a registered source_id (§4.5)`);
      }
      if (ch.track === "peer_review" && ch.to === "passed" && !isJournalSource(source)) {
        err(`${cw}: peer review passed requires a journal or equivalent record — a preprint or Lean check is not peer review (§4.5)`);
      }
    }

    // Trust base (§4.9): every check / statement review that supports a track.
    const isCheck = ["independent_check", "self_reported_check", "statement_review"].includes(e.kind);
    if (isCheck && changes.length && !arr(e.trust_base).length) {
      err(`${w}: a ${e.kind} supporting a track needs a visible trust_base — an absent field never means "fine" (§4.9)`);
    }
    for (const [i, t] of arr(e.trust_base).entries()) {
      const tw = `${w} trust_base[${i}]`;
      if (!str(t?.item)) err(`${tw}: item is required`);
      if (!TRUST_STATUSES.includes(t?.status)) err(`${tw}: status "${t?.status}" is not one of ${TRUST_STATUSES.join(", ")} (§4.9)`);
      if ((t?.status === "unknown" || t?.status === "not_applicable") && !str(t?.note)) {
        err(`${tw}: "${t.status}" needs a note saying why (§4.9)`);
      }
      if (t?.source_id != null) ref(sources, t.source_id, tw, "source_id");
      else err(`${tw}: trust-base statuses are sourced — source_id is required (§4.9)`);
    }

    if (claim) {
      const known = new Set(arr(claim.challenges).map((c) => c?.id));
      for (const r of arr(e.challenge_results)) {
        if (r?.challenge_id != null && known.size && !known.has(r.challenge_id)) {
          err(`${w}: challenge_results names "${r.challenge_id}", not a challenge of ${claim.id}`);
        }
      }
    }
  }

  // ---- settlement requirements (§4.8), against derived state -----------
  for (const c of claims.values()) {
    const w = `claims "${c.id}"`;
    const state = deriveClaimState(data, c.id);
    if (!state.events.length) warn(`${w}: no events — a claim exists on the map from its first event (§5.2)`);
    const reqs = arr(c.settlement_requirements);
    const seen = new Set();
    for (const [i, r] of reqs.entries()) {
      const rw = `${w} settlement_requirements[${i}]`;
      if (!str(r?.id)) err(`${rw}: id is required`);
      else if (seen.has(r.id)) err(`${w}: duplicate settlement requirement id "${r.id}"`);
      else seen.add(r.id);
      if (!TRACKS.includes(r?.track)) err(`${rw}: track "${r?.track}" is not one of ${TRACKS.join(", ")}`);
      if (!str(r?.requirement)) err(`${rw}: requirement text is required — name the missing evidence (§4.8)`);
      if (r?.source_id != null) ref(sources, r.source_id, rw, "source_id");
      checkDate(r?.recorded_at, `${rw} recorded_at`);
      if (r?.satisfied_by_event_id != null) {
        const ev = events.get(r.satisfied_by_event_id);
        if (!ev) err(`${rw}: satisfied_by_event_id "${r.satisfied_by_event_id}" does not resolve`);
        else {
          if (ev.claim_id !== c.id) err(`${rw}: satisfying event "${ev.id}" belongs to another claim`);
          const src = ev.source_id ? sources.get(ev.source_id) : null;
          if (!src || isSecondarySource(src)) err(`${rw}: a requirement is satisfied only by a primary event (§4.8, §7.4)`);
          if (!arr(ev.track_changes).some((ch) => ch?.track === r.track)) {
            err(`${rw}: satisfying event "${ev.id}" does not touch the ${r.track} track — satisfying one track never clears another (§4.8)`);
          }
        }
      }
    }
    if (!state.retracted) {
      for (const track of TRACKS) {
        if (state.tracks[track].badge !== "passed" && !reqs.some((r) => r?.track === track)) {
          err(`${w}: ${track} is ${state.tracks[track].badge} but "What would settle this?" names no missing evidence for it (§4.8, §7.4)`);
        }
      }
    }
  }

  // ---- collections (one release, items inside; never map pins) ----
  for (const c of byId.collections.values()) {
    const w = `collections "${c.id}"`;
    if (!str(c.title) || !str(c.role_label)) err(`${w}: title and honest role_label are required`);
    if (!arr(c.items).length) err(`${w}: items are required`);
    for (const id of arr(c.source_ids)) ref(sources, id, w, "source_id");
    if (!arr(c.source_ids).length) err(`${w}: primary source_ids are required`);
    for (const it of arr(c.items)) {
      if (!str(it?.name)) err(`${w}: every item needs a name`);
      for (const t of TRACKS) if (!BADGES.includes(it?.[t])) err(`${w} item "${it?.name}": ${t} must be one of the five badges, kept separate`);
    }
    if (c.position != null) err(`${w}: collections have no map position — items are not pins`);
  }

  // ---- evidence (§4.11) -------------------------------------------------
  const SIZE_LIMITS = { thumbnail: 100 * 1024, image: 500 * 1024, diagram: 500 * 1024,
                        statement_excerpt: 500 * 1024, document: 2 * 1024 * 1024, log: 2 * 1024 * 1024 };
  for (const ev of byId.evidence.values()) {
    const w = `evidence "${ev.id}"`;
    if (!EVIDENCE_KINDS.includes(ev.kind)) err(`${w}: kind "${ev.kind}" is not in the §4.11 vocabulary`);
    if (ev.claim_id == null) err(`${w}: claim_id is required`); else ref(claims, ev.claim_id, w, "claim_id");
    if (ev.event_id != null) ref(events, ev.event_id, w, "event_id");
    if (!str(ev.source_id)) err(`${w}: a registered primary source_id is required — no unprovenanced artifacts (§4.11)`);
    else ref(sources, ev.source_id, w, "source_id");
    const url = ev.canonical_url ?? ev.url ?? ev.primary_url;
    if (!str(url)) err(`${w}: canonical primary-source URL is required (§4.11)`); else checkUrl(url, w);
    const captured = ev.captured_at ?? ev.retrieved_at;
    if (!str(captured)) err(`${w}: captured_at or retrieved_at is required (§4.11)`); else checkDate(captured, `${w} capture date`);
    if (!str(ev.caption)) err(`${w}: caption is required (§4.11)`);
    if (!str(ev.rights_basis)) err(`${w}: rights_basis is required, even when it is link_only_rights_unresolved (§4.11)`);
    if ((ev.kind === "image" || ev.kind === "diagram") && !str(ev.alt_text)) {
      err(`${w}: every image has alt text (§4.11, §6.9)`);
    }
    if ((ev.kind === "document" || ev.kind === "log") && !str(ev.text_summary) && !str(ev.summary)) {
      err(`${w}: every document or log has a text summary (§4.11, §6.9)`);
    }
    const stored = str(ev.stored_file) || str(ev.file) || str(ev.path);
    if (stored && stored !== "link_only") {
      if (ev.rights_basis === "link_only_rights_unresolved") {
        err(`${w}: stored file with unresolved rights — link only until the basis is documented (§4.11)`);
      }
      const limit = SIZE_LIMITS[ev.kind];
      const size = ev.byte_size ?? ev.size_bytes ?? ev.bytes;
      if (limit && Number.isFinite(size) && size > limit) {
        err(`${w}: stored ${ev.kind} is ${size} bytes, over the §4.11 limit of ${limit} — larger material stays linked`);
      }
    }
  }

  // ---- connections (§4.7) -----------------------------------------------
  for (const cn of byId.connections.values()) {
    const w = `connections "${cn.id}"`;
    const from = cn.from ?? cn.from_claim_id, to = cn.to ?? cn.to_claim_id;
    if (from == null || to == null) err(`${w}: from and to claims are required`);
    else { ref(claims, from, w, "from claim"); ref(claims, to, w, "to claim"); }
    if (cn.kind === "same_release") err(`${w}: same_release is derived from release_id, never hand-stored (§4.7)`);
    else if (!CONNECTION_KINDS.includes(cn.kind)) err(`${w}: kind "${cn.kind}" is not in the §4.7 vocabulary`);
    if (!str(cn.source_id)) err(`${w}: a meaningful connection needs a source_id, not the updater's inference (§4.7)`);
    else ref(sources, cn.source_id, w, "source_id");
    if (!str(cn.valid_from)) err(`${w}: valid_from is required so the timeline draws nothing early (§4.7)`);
    else checkDate(cn.valid_from, `${w} valid_from`);
  }

  // ---- no merged verdict anywhere ---------------------------------------
  for (const name of ["claims", "events", "landmarks", "actors", "releases"]) {
    for (const item of arr(data[name])) {
      const found = [];
      findForbiddenKeys(item, `${name} "${item?.id}"`, found);
      for (const path of found) {
        err(`${path}: no overall score, percentage, or merged verdict field exists (§1.2, §7.4)`);
      }
    }
  }

  // ---- catalogue snapshot (schema v2) ------------------------------------
  validateCatalogue(data, err);

  // ---- editorial explainers + glossary (brief §9) ------------------------
  validateLearning(data, err);

  // ---- mathematical notation in every prose field (§1.6) -----------------
  for (const name of [...COLLECTIONS, "meta", "quarantine", "rejected", "explainers", "glossary"]) {
    if (data[name] != null) checkNotation(data[name], name, name, null, err);
  }

  return { errors, warnings };
}

async function checkLinks(data) {
  const problems = [];
  for (const s of arr(data.sources)) {
    if (!str(s?.url)) continue;
    try {
      const res = await fetch(s.url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(15000) });
      if (!res.ok) problems.push(`sources "${s.id}": ${s.url} answered HTTP ${res.status} (flagged, history kept — §7.4)`);
    } catch (e) {
      problems.push(`sources "${s.id}": ${s.url} unreachable (${e.message}) (flagged, history kept — §7.4)`);
    }
  }
  return problems;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const wantLinks = args.includes("--check-links");
  const dataDir = args.find((a) => !a.startsWith("--"))
    || join(dirname(fileURLToPath(import.meta.url)), "..", "data");
  let data;
  try {
    data = loadData(dataDir);
  } catch (e) {
    console.error(`Could not load data from ${dataDir}: ${e.message}`);
    process.exit(2);
  }
  const { errors, warnings } = validateData(data);
  // The in-app updater (v3.2) compares releases against TRACKER_CONFIG.version,
  // and Android takes its version from package.json: the two must never drift.
  try {
    const root = join(dirname(fileURLToPath(import.meta.url)), "..");
    const pkgV = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
    const cfgSrc = readFileSync(join(root, "www", "js", "config.js"), "utf8");
    const cfgV = (cfgSrc.match(/version:\s*"([^"]+)"/) || [])[1];
    if (cfgV !== pkgV) errors.push(`version drift: www/js/config.js has "${cfgV}", package.json has "${pkgV}" — keep them in step`);
  } catch (e) { errors.push(`version drift check could not run: ${e.message}`); }
  if (wantLinks) warnings.push(...await checkLinks(data));
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.error(`error:   ${e}`);
  const counts = COLLECTIONS.map((n) => `${arr(data[n]).length} ${n}`).join(", ") +
    (data.catalogue ? `, ${data.catalogue.openai.families.length} catalogue families, ` +
      `${data.catalogue.openai.manuscripts.length} manuscripts, ${data.catalogue.graph.nodes.length} graph nodes` : "");
  console.log(`\n${counts}.`);
  if (errors.length) {
    console.error(`INVALID: ${errors.length} error(s), ${warnings.length} warning(s).`);
    process.exit(1);
  }
  console.log(`Valid${warnings.length ? ` (${warnings.length} warning(s))` : ""}.`);
}
