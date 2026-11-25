# Crossword Specification

## Dictionaries
| Language | Entries | Source | License | Status |
|---|---:|---|---|---|
| Arabic | 817 (14 categories: language, general knowledge, capitals, mathematics, animals, plants, science, countries, geography, professions, technology, Saudi Arabia, literature, history) | written for this project in the previous phase (`clue_data.py`) | project-original (owner) | structurally valid; clue semantics not independently reviewed |
| English | 175 (math, programming, computing, science, general) | written for V2 (`data/source/dictionaries/en-clues.source.json`) | project-original (owner) | same |
Entry fields: id, word (displayed spelling), normalized, language, length, clue, category (+ Arabic/English category labels for Arabic), difficulty (length heuristic: ≤4→1, 5–6→2, 7–8→3, ≥9→4), source, license, verificationStatus. Build: `scripts/data/build_dictionaries.py`.

## Arabic normalization (grid form only; displayed spelling never changes)
Remove harakat/tanween/shadda/sukun/dagger alif and tatweel; أ إ آ ٱ → ا; keep ء ؤ ئ ة ى distinct; remove spaces/hyphens in multi-word answers (clue shows word count); map Persian look-alikes ی ک ە ۀ; reject digits/Latin. Tests cover hamza, alif, taa marbuta, alif maqsura, diacritics, tatweel, multi-word.

## Generator (`crossword@2.0.0`)
Free-form criss-cross: longest words first, best intersection placement, adjacency rules, bounding box per level (L1 9×9 6–8 words … L5 15×15 16–22 words), 40 attempts, best kept. Numbering: rows top→bottom, columns from the reading start side.
Independent validation: every maximal run ≥ 2 is a placed word, intersections consistent, connected, numbering recomputed, no repeated answer. **Semantic uniqueness of natural-language clues is not verified** (displayed to the user).

## Open decisions
Quantity targets, themed sets, dictionary growth, semantic review process.
