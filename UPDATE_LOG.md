## 3.3.10 — 2027-01-01

- Langlands GL_n claim: the statement lane moves from Not found to
  Partial, for the bridge formulations only. Sutherland's team wrote 52
  shorter statements over Mathlib alone (BridgesPCurvature 2,
  BridgesLanglands 22, BridgesFurther 28), derived each in Lean from
  gln's Results theorems - derivations 20 of 24 checks passed, 4 con-ron
  checks no verdict, nothing rejected - and independent reviews checked
  that the statement files say what they purport to say (descriptions
  and comments corrected in review; one added statement unreviewed).
  gln's own 37,779 lines of Challenge definitions remain unaudited, and
  the formal lane is unchanged (6 of 8, con-ron outstanding).
- Full BSD claim: Sutherland's page (updated 2027-01-01) reports the two
  author patches are now in openai/math itself, since commit a2bbc6fd79ca
  of 31 December 2026. The 88/88 result is unchanged, and the completed
  formal check now stands on the repository's own content; the
  patched-scope caveat recorded in 3.3.7 is resolved as a matter of
  repository state.

## 3.3.9 — 2026-12-30

- Catalogue backfill, first completed batch: 25 more per-family Lean docs
  fetched from openai/math at the pinned 2026-12-17 commit (families 087,
  089–092, 094–100, 102–114), raising fetched docs from 38 to 63 of 253
  (190 unfetched). Each newly fetched family now carries its parsed doc
  record (title, accompanying papers, Comparator challenge files), and 19
  manuscripts named in those docs gained doc evidence: manuscripts with
  listed evidence 215 → 234, doc-not-fetched 300 → 281. A Lean doc listed
  or fetched is never an independent pass; no verdicts changed.
- The challenge pool's "fetch stopped at 38/253" wording and the shared
  manuscript scope note no longer carry the stale audit tally; both now
  describe the backfill as in progress.
- The weekly backfill job now works in this long-lived copy instead of a
  fresh clone (Aaron's decision, 2026-12-30, after the fresh clone was
  itself blocked by an execution-risk check).

## 3.3.8 — 2026-12-30

- A major new claim joins the tracker: the anonymous constantterm/gln Lean library (posted December 29), claiming Langlands reciprocity for $\mathrm{GL}_n$ over number fields together with the Ramanujan and Selberg conjectures, the grand Riemann hypothesis, automorphy for motives and Fontaine-Mazur for abelian varieties - $129{,}496$ files, $18{,}164{,}373$ lines, one challenge file, no paper and no named author. It qualifies under the five-part gate: a primary artifact with precise statements, a public check path, a problem of the first standing, and a formal lane with recordable content on day two. Andrew Sutherland's independent check stands at $6$ of $8$ checks passed and none rejected, including comparator; the two con-ron checks gave no verdict because the $99.7$ GB export is too large for that checker, so the formal track reads Partial. Statement match is unverified - the challenge file defines everything its statements use in $37{,}779$ lines of author-written definitions, which no expert has audited - and there is no peer review.
- The full Birch and Swinnerton-Dyer entry gains Michael Rubinstein's completed corroboration: on his separate two-patch tree the sandboxed Comparator ($11$ of $11$) and the per-challenge paranoid replay ($10$ of $10$) have now finished, completing that tree's verification; his published-commit run is still in progress, with no rejection anywhere. No track changes: the formal lane already stands at Passed on Sutherland's completed run (recorded in 3.3.7, published together with this release), and the statement-match lane is untouched. Data now runs through December 30.

## 3.3.7 — 2026-12-29

- The full Birch and Swinnerton-Dyer claim (family 387) completes its independent formal check. Andrew Sutherland's page, updated December 29, reports all 88 checks passed across the eleven challenges, none rejected: two challenges on the published commit, and nine on that commit with two proof-only patches from the authors applied — the patches change six solution files and no challenge file (the challenge exports are identical), after Lean's own kernel could not finish checking the nine published exports within the memory of any machine tried (up to 1.5 TB, and a stopped 4 TB attempt; a checker limit, not a rejection). The formal track therefore moves from Partial to Passed, on that stated scope. Michael Rubinstein's second check at Waterloo corroborates: on his separate two-patch tree the module replay is complete at 18,108 of 18,108 and the combined export passes all six kernels, while his published-commit run is still finishing. Statement match stays unverified — both checkers state that whether the challenge statements say what the papers claim is a separate human task — and there is still no peer review. Data now runs through December 30.

## 3.3.6 — 2026-12-27

- A major new claim joins the tracker: OpenAI's full Birch and Swinnerton-Dyer formula (family 387; eight manuscripts dated December 25, merged December 27) — rank and leading coefficient for every abelian variety over a number field, plus strong BSD for elliptic curves over Q. This is the leading coefficient the December 19 rank claim left undetermined. Sutherland's independent check is under way: 70 of 88 checks passed, none rejected, the main challenge at 6 of 8 with comparator and the Lean paranoid kernel still running, so the formal track reads Partial. Statement match is unverified — Sutherland states his checks do not answer whether the challenge statements say what the papers claim — and there is no peer review. The same merge's correction to Proposition 18.3 of the December 19 Sha-finiteness paper (theorem statement unchanged) is recorded on the BSD rank claim. Data now runs through December 27.

## 3.3.5 — 2026-12-26

- A monitored claim joins the tracker: Andrew Granville's "The abc…d-conjecture and beyond" (Hexagon, December 24). Granville derives abc-type bounds — Wooley's conjecture in general, the four-term Browkin–Brzeziński case with best-possible exponent 3, and a multi-term Fermat finiteness theorem — from Vojta's conjecture, which the paper takes as proved by OpenAI's December 2026 manuscript and Lean formalization. AxiomProver formalized the paper's results in Lean, but that is the authors' own side of the record: no independent rebuild or outside check has been found, and the paper is unrefereed, so all three tracks start at Not found, with the entry recording what would settle each one. The claim is linked to the abc claim, whose family carries the Vojta material it builds on. Entered on Aaron's instruction as a monitored claim. Data now runs through December 24.

## 3.3.4 — 2026-12-22

- BSD gains a second independent build. Tokuhiro Eto's paper (deposited December 21) reports rebuilding the rank theorem and its dependencies from source at the same commit: 14,694 modules, exit code 0, and no sorryAx in the dependency closure, computed two independent ways. It corroborates Sutherland's pass — the formal grade was already Passed on a stronger run (Eto ran no Comparator and no independent kernel, and says so), so no grade changes. His reading of the formal statement as the rank equality is recorded on the statement lane, which stays Partial: the reading presupposes Mathlib's definitions, the gap already on record. The paper is an unrefereed examination of the proof, not peer review, so that lane is untouched. Data now runs through December 22.

