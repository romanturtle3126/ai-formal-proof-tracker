// Bundle data/*.json into www/data.js (offline; no fetch, no CDN).
// Quarantine/rejected never ship: no verdicts, links, or reasons, and
// candidates never become map nodes.
//
// Reproducible catalogue import (local files only, no network):
//   node scripts/build-data.mjs --import-audit ../expansion-audit-2026-12-17
// reads build-prep/data/split-ii-full-catalogue.json + graph.json from that
// audit directory, strips the pending/quarantine `other` lane entirely
// (the pending candidates were NOT approved), adds the promoted-claim
// overlays and the two non-OpenAI graph nodes, and writes
// data/catalogue.json before bundling. Without the flag it bundles the
// catalogue.json already in data/, so the app is standalone.
import { writeFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadData } from "./validate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flagAt = args.indexOf("--import-audit");
const auditDir = flagAt >= 0 ? args[flagAt + 1] : null;
const positional = args.filter((a, i) => a !== "--import-audit" && !(flagAt >= 0 && i === flagAt + 1));
const dataDir = positional[0] || join(root, "data");
const out = positional[1] || join(root, "www", "data.js");

// Promoted claims stay distinct claims; these links only say which broader
// catalogue family each sits inside. Counts never add claims to families.
// Beal/FLT is family 385 only — no parent claim, no invented verdict.
const OVERLAYS = [
  { claim_id: "openai-schanuel-2026", family_id: "openai-family-382", family_number: "382",
    basis: "Schanuel is a Sutherland-mapped challenge of family 382 in the Dec 17 audit" },
  { claim_id: "openai-abc-2026", family_id: "openai-family-383", family_number: "383",
    basis: "ClassicalABC is a Sutherland-mapped challenge of family 383 in the Dec 17 audit" },
  { claim_id: "openai-extended-riemann-2026", family_id: "openai-family-384", family_number: "384",
    basis: "ExtendedRiemannHypothesis is a Sutherland-mapped challenge of family 384 in the Dec 17 audit" },
];

function importAudit(dir) {
  const splitPath = join(dir, "build-prep", "data", "split-ii-full-catalogue.json");
  const graphPath = join(dir, "build-prep", "data", "graph.json");
  const splitRaw = readFileSync(splitPath), graphRaw = readFileSync(graphPath);
  const sha = (b) => createHash("sha256").update(b).digest("hex");
  const split = JSON.parse(splitRaw), graph = JSON.parse(graphRaw);
  // `other` (pending encode-now + quarantine/exclude) and shipped_reference
  // are dropped here and never reach data/ or www/.
  const { meta, openai, alpoge_collection } = split;
  delete meta.counts.other_encode_now_pending_aaron_approval;
  delete meta.counts.other_quarantine_or_exclude_groups;
  meta.sources = meta.sources.filter((s) => !s.startsWith("other/"));
  meta.sources.push("build-prep/data/graph.json");
  meta.publication_status = "catalogue_snapshot";
  meta.caveats = meta.caveats.filter((c) => !c.startsWith("Unaudited verdicts"));
  meta.caveats.push(
    "Catalogue families are not promoted claims and carry no family verdict; promoted claims keep their own separate formal / statement / peer tracks.",
    "Pending candidates and quarantine material are not in this catalogue.");
  meta.snapshot = {
    label: "OpenAI catalogue snapshot as of the pinned commit, audited 2026-12-17",
    as_of: meta.as_of,
    openai_commit: meta.openai_commit,
    timeline_scrubbed: false,
    note: "Most families have no established public release date (directory dates are not release dates; history.md dates only a few families and events), so the catalogue is a labelled snapshot, never scrubbed by the timeline. Promoted claims keep event reconstruction.",
  };
  meta.coverage = {
    lean_docs_listed: 253, lean_docs_fetched: 38, lean_docs_unfetched: 215,
    exact_formalized_manuscript_count: null,
    exact_formalized_manuscript_count_note: "unknown: a GitHub 429 stopped the per-family Lean docs at 38/253; 215 docs unfetched. The lab's ~42% has no numerator and is not encoded as a count. A Lean doc listed is never an independent pass.",
    missing_family_numbers: ["045", "061", "070", "123", "163"],
    disciplines: 17,
  };
  meta.field_labels = {
    title_verbatim_contents: "lab's wording, not a tracker verdict",
    description_verbatim_contents: "lab's wording, not a tracker verdict",
    title_tex_verbatim_overview: "lab's wording (LaTeX), not a tracker verdict",
    summary_tex_verbatim_overview: "lab's wording (LaTeX), not a tracker verdict",
    abstract_verbatim_contents: "lab's abstract text, not a tracker verdict",
  };
  meta.provenance = {
    audit: "expansion-audit-2026-12-17 (local files only; no network in this import)",
    split_ii_sha256: sha(splitRaw), graph_sha256: sha(graphRaw),
    stripped: "split-ii `other` lane (pending candidates, quarantine/exclude groups) and shipped_reference",
  };
  meta.counts.graph_content_nodes = graph.nodes.filter((n) => n.kind !== "discipline_hub").length;
  meta.counts.graph_discipline_hubs = graph.nodes.filter((n) => n.kind === "discipline_hub").length;

  const overlayByFamily = {};
  for (const o of OVERLAYS) (overlayByFamily[o.family_id] ??= []).push(o.claim_id);
  for (const f of openai.families) {
    f.publication_status = "catalogue_snapshot";
    f.promoted_claim_ids = overlayByFamily[f.id] || [];
  }

  // Graph: 380 families + 17 hubs from the audit, plus the two explicit
  // non-OpenAI content nodes (382 content nodes total, as in graph C).
  const hubs = Object.fromEntries(graph.nodes.filter((n) => n.kind === "discipline_hub").map((n) => [n.label, n]));
  const seedNear = (id, discipline) => {
    const h = parseInt(createHash("sha256").update(id).digest("hex").slice(0, 8), 16);
    const hub = hubs[discipline], a = (h % 6283) / 1000, r = 25 + (Math.floor(h / 6283) % 70);
    return { x: Math.round((hub.seed.x + r * Math.cos(a)) * 100) / 100,
             y: Math.round((hub.seed.y + r * Math.sin(a)) * 100) / 100,
             z: (h % 121) - 60, basis: "sha256(stable id) — deterministic, not geography" };
  };
  for (const n of graph.nodes) {
    if (n.kind !== "catalogue_family") continue;
    n.formal_waiting = !n.lean_doc;
    n.promoted_claim_ids = overlayByFamily[n.id] || [];
  }
  graph.nodes.push(
    { id: "alpoge-anonymous-claude-2026", kind: "collection",
      label: "Alpöge–Anonymous–Claude", label_tex: "Alpöge–Anonymous–Claude",
      discipline: "Number theory",
      discipline_note: "arithmetic geometry / number theory collection, clustered with Number theory; not a source-catalogue discipline",
      lab: null, lab_note: "Levent Alpöge, an unnamed colleague, and Claude; not an Anthropic lab entry",
      lean_doc: null, formal_waiting: false, formal_evidence: "independent_checks_listed",
      counts: { published_statements: 41, target_theorems: 59, further_listed: 62, further_standalone: 60 },
      collection_id: "alpoge-anonymous-claude-2026", prominent: true,
      seed: seedNear("alpoge-anonymous-claude-2026", "Number theory") },
    { id: "equational-theories-2025", kind: "promoted_claim",
      label: "Equational Theories Project", label_tex: "Equational Theories Project",
      discipline: "Mathematical logic",
      discipline_note: "universal algebra / logic claim, clustered with Mathematical logic; not a source-catalogue discipline",
      lab: "ETP", lean_doc: null, formal_waiting: false, formal_evidence: "formal_partial",
      formal_note: "classical automation, formal partial — graph extension external to Lean; see the claim record",
      claim_id: "equational-theories-2025", prominent: true,
      seed: seedNear("equational-theories-2025", "Mathematical logic") });
  graph.edges.push(
    { from: "alpoge-anonymous-claude-2026", to: hubs["Number theory"].id,
      kind: "discipline_cluster_assignment", basis: "tracker cluster assignment (arithmetic geometry / number theory), not a source catalogue" },
    { from: "equational-theories-2025", to: hubs["Mathematical logic"].id,
      kind: "discipline_cluster_assignment", basis: "tracker cluster assignment (universal algebra / logic), not a source catalogue" });
  const byKind = {};
  for (const e of graph.edges) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
  graph.meta = { ...graph.meta,
    purpose: "graph C: 2D clustered discipline hubs by default, 3D toggle, search/filters; no territories",
    default_nodes: "382 content nodes (380 OpenAI families + Alpöge–Anonymous–Claude collection + Equational Theories claim) + 17 discipline hubs; manuscripts/challenges expand on demand",
    snapshot_note: "Catalogue nodes are a labelled snapshot, not timeline-scrubbed.",
    counts: { nodes_default: graph.nodes.length, content_nodes: graph.nodes.filter((n) => n.kind !== "discipline_hub").length, discipline_hubs: graph.nodes.filter((n) => n.kind === "discipline_hub").length,
              edges_total: graph.edges.length, edges_by_kind: byKind } };

  const catalogue = { meta, openai, alpoge_collection, graph, promoted_overlays: OVERLAYS };
  writeFileSync(join(dataDir, "catalogue.json"), JSON.stringify(catalogue, null, 1) + "\n");
  console.log(`Imported audit catalogue -> ${join(dataDir, "catalogue.json")} ` +
    `(${openai.families.length} families, ${openai.manuscripts.length} manuscripts, ` +
    `${graph.nodes.length} graph nodes, ${graph.edges.length} edges; other lane stripped).`);
}

if (auditDir) importAudit(resolve(auditDir));
const data = loadData(dataDir);
const missing = ["fields", "claims", "events", "sources", "actors", "meta", "catalogue"]
  .filter((n) => data._missing.includes(n) || data[n] == null);
if (missing.length) { console.error("Refusing to bundle, missing: " + missing.join(", ")); process.exit(1); }
const { _missing, quarantine, rejected, ...bundle } = data;
bundle.queue = []; // 4A: quarantine stays in data, never a visible list
mkdirSync(dirname(out), { recursive: true });
// Fast start (v1.2): the bundle is split in two. data.js holds everything a
// first screen needs; data-detail.js holds the per-family manuscripts and the
// Comparator challenge pool, which only family pages and search use. The app
// loads the detail file after its first render. Counts that screens show
// before it arrives are precomputed here, from the same arrays, so they can
// never disagree with the detail file.
const oa = bundle.catalogue.openai;
const { manuscripts, challenges_pool_all_known, ...oaCore } = oa;
oaCore.detail_counts = {
  manuscripts: manuscripts.length,
  challenges: challenges_pool_all_known.length,
  challenges_mapped: challenges_pool_all_known.filter((c) => c.family_id_mapped).length,
};
// Counts are derived from the payload being shipped, never hand-maintained:
// the graph's content-node count and the claim count overwrite whatever the
// source files carry, so the metadata cannot drift from the app again.
const _contentNodes = bundle.catalogue.graph.nodes.filter((n) => n.kind !== "discipline_hub").length;
const _hubNodes = bundle.catalogue.graph.nodes.filter((n) => n.kind === "discipline_hub").length;
bundle.meta.counts.graph_content_nodes = _contentNodes;
bundle.meta.counts.graph_discipline_hubs = _hubNodes;
bundle.catalogue.meta.counts.graph_content_nodes = _contentNodes;
bundle.catalogue.meta.counts.graph_discipline_hubs = _hubNodes;
bundle.catalogue.meta.counts.shipped_claims_unchanged = bundle.claims.length;
if (bundle.catalogue.graph.meta?.counts) {
  bundle.catalogue.graph.meta.counts.content_nodes = _contentNodes;
  bundle.catalogue.graph.meta.counts.discipline_hubs = _hubNodes;
  bundle.catalogue.graph.meta.counts.nodes_default = bundle.catalogue.graph.nodes.length;
}
const core = { ...bundle, catalogue: { ...bundle.catalogue, openai: oaCore } };
const detail = { manuscripts, challenges_pool_all_known };
const head = "// Generated by scripts/build-data.mjs — do not edit.\n";
writeFileSync(out, head + "window.TRACKER_DATA = " + JSON.stringify(core) + ";\n");
const detailOut = join(dirname(out), "data-detail.js");
writeFileSync(detailOut, head + "window.TRACKER_DETAIL = " + JSON.stringify(detail) + ";\n");
const kb = (f) => Math.round(statSync(f).size / 1024);
console.log(`Wrote ${out} (${kb(out)} KB): ${bundle.claims.length} claims, ${bundle.events.length} events, ` +
  `${oa.families.length} catalogue families, ` +
  `${bundle.catalogue.graph.nodes.length} graph nodes (data ${bundle.meta.data_date}).`);
console.log(`Wrote ${detailOut} (${kb(detailOut)} KB): ${manuscripts.length} manuscripts, ` +
  `${challenges_pool_all_known.length} challenge configs (${oaCore.detail_counts.challenges_mapped} exact-mapped).`);
