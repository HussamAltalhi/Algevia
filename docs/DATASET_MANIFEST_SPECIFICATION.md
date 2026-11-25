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
Integrity: SHA-256 of the exact bytes (git stores them byte-exact via `.gitattributes -text`). Checked by vitest (sampled) and by the SymPy verifier (all files).
