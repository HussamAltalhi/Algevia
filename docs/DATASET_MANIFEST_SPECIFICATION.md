# Dataset Manifest Specification

## Root `public/data/manifest.json`
`schemaVersion`, `datasetVersion`, `created`, `categories[]` (`id, slug, nameEn, nameAr, target, count, manifest, bytes`), `totals{target,count,bytes}`.

## Category `public/data/mathematics/<slug>/manifest.json`
| Field | Meaning |
|---|---|
| datasetId | `algevia-math-<slug>` |
| categoryId, slug, nameEn, nameAr | identity |
| schemaVersion / version / generatorVersion | `2.0` / dataset version / `<cat>@<engine version>` |
| created | ISO timestamp of the build |
| target / exerciseCount | approved target / actual records |
| subcategories | engine subcategory ids |
| levels[] | per level: quota, count, imported (legacy), generated, attempts, rejectedDuplicates, rejectedInvalid, exhausted |
| validation | `typescriptIndependent` (always "passed" — failing records are never written) and `sympy` (stamped by the SymPy verifier with date, tool version, checked/records) |
| files[] | `path, difficulty, count, bytes, sha256, firstId, lastId` |

Chunk file: `{ schemaVersion, category, difficulty, part, exercises: [...] }`.

## Extension datasets (Algevia 3.0 Release C, D-65)
New verified mathematics is published beside the baseline, never inside it: dataset 2.1.0 (`manifest.json`,
`mathematics/`, 220 chunks) stays byte-identical. The extension dataset 3.0.0 has its own root
`public/data/mathematics-ext/manifest.json` with the same fields plus `datasetId` (`algevia-math-ext`),
`kind: "extension"` and `baseline` (the baseline version it sits beside, `2.1.0`); its category entries point to
`mathematics-ext/<slug>/manifest.json` (`datasetId` `algevia-math-ext-<slug>`, `version` `3.0.0`), with the same
chunk layout and checksums. Built by `node scripts/build-ext.ts` (deterministic, seed `corpus-ext|<cat>|L<n>`),
verified by `verify_corpus_sympy.py --root mathematics-ext/manifest.json [--stamp]` and
`verify_steps.py --root mathematics-ext/manifest.json`. The app finds a category in the baseline root first, then in
the extension root (`src/data/corpus.ts`); a learning record of an extension exercise carries dataset version 3.0.0.
The Computer Science dataset 1.0.0 (Release D, D-66) follows the same layout under `public/data/cs/`: root
`cs/manifest.json` with `datasetId` `algevia-cs`, `kind: "domain"` and `domain: "cs"` (no `baseline`: it is a subject
of its own, never counted as mathematics), category manifests `cs/<slug>/manifest.json` (`algevia-cs-<slug>`,
`version` `1.0.0`). Built by `node scripts/build-ext.ts --dataset cs` (seed `corpus-cs|<cat>|L<n>`), verified with
`--root cs/manifest.json` by both verifiers; the app looks it up after the two mathematics roots.
Generated exercises (`G-…`) belong to no dataset and carry their seed instead.
Integrity: SHA-256 of the exact bytes (git stores them byte-exact via `.gitattributes -text`). Checked by vitest (sampled) and by the SymPy verifier (all files).
