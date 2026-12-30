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
Every later dataset follows the same rules. All seven, looked up by the app in this order:

| Dataset | Root manifest | Exercises | Built by |
|---|---|---:|---|
| mathematics 2.1.0 (C01–C14) | `manifest.json` | 51,000 | `build-corpus.ts` |
| mathematics 3.0.0 (C15–C20, D-65) | `mathematics-ext/manifest.json` | 10,500 | `build-ext.ts` |
| mathematics 3.1.0 (C21–C23, D-72) | `mathematics-31/manifest.json` | 6,000 | `build-ext.ts --dataset m31` |
| mathematics 3.2.0 (C24–C36, D-77) | `mathematics-32/manifest.json` | 32,500 | `build-ext.ts --dataset m32` |
| Computer Science 1.0.0 (CS01–CS09, D-66) | `cs/manifest.json` | 9,000 | `build-ext.ts --dataset cs` |
| Computer Science 1.1.0 (CS10–CS16, D-73) | `cs-11/manifest.json` | 7,000 | `build-ext.ts --dataset cs11` |
| Computer Science 1.2.0 (CS17–CS29, D-78) | `cs-12/manifest.json` | 13,000 | `build-ext.ts --dataset cs12` |

Published datasets are frozen. When the name of a category changes in the app, the manifest keeps the published one: the registry then holds it as
`publishedAr` (only CS20), and the build writes that value (`tests/unit/data-schema.test.ts`).
Lessons are no dataset of exercises; their index `learn/manifest.json` is described in `docs/EDUCATIONAL_CONTENT_SPEC.md`.

Generated exercises (`G-…`) belong to no dataset and carry their seed instead.
Integrity: SHA-256 of the exact bytes (git stores them byte-exact via `.gitattributes -text`). Checked by vitest (sampled) and by the SymPy verifier (all files).
