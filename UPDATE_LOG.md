## 3.3.4 — 2026-12-22

- BSD gains a second independent build. Tokuhiro Eto's paper (deposited December 21) reports rebuilding the rank theorem and its dependencies from source at the same commit: 14,694 modules, exit code 0, and no sorryAx in the dependency closure, computed two independent ways. It corroborates Sutherland's pass — the formal grade was already Passed on a stronger run (Eto ran no Comparator and no independent kernel, and says so), so no grade changes. His reading of the formal statement as the rank equality is recorded on the statement lane, which stays Partial: the reading presupposes Mathlib's definitions, the gap already on record. The paper is an unrefereed examination of the proof, not peer review, so that lane is untouched. Data now runs through December 22.

