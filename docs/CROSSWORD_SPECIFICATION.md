# Crossword Specification

## Dictionaries

Two versions are published (D-69). **2.0** (`ar.json`, `en.json`) is frozen byte for byte: a stored crossword or word
search is rebuilt from the entries it was made from (its puzzle reference records `dict`; none recorded = 2.0).
**3.0** (`ar-3.json` 930 entries, `en-3.json` 437) is used for new puzzles: 2.0 with 76 reviewed corrections
(`data/source/dictionaries/corrections-3.json`, by id with a reason; one duplicate dropped) plus new original entries
(`ar-3.additions.source.json`: computer science, education, nature, vocabulary; `en-3.additions.source.json`:
geography, animals, nature, history, education, technology, vocabulary, more general knowledge and science). Every
entry of 3.0 has theme labels in both languages; the build refuses a clue that contains its own answer. The review
of all 992 entries (AUD-029) was model-assisted with every finding checked by hand; root-sharing leaks can only be
found by review, the build catches whole-word ones.

**Compact copies (D-88).** The app loads `dictionaries/app/{ar,en}-3.json`: the same entries without the fields it never reads
(normalised form where equal, length, source, licence, review status), with each theme label stored once. They are built from the full
files by `app/frontend/scripts/build-app-dictionaries.ts`; `--check` and `tests/unit/dictionaries.test.ts` compare both. The full
files stay published as the record of every entry. A new dictionary version needs the compact copies rebuilt.

Version 2.0:

| Language | Entries | Source | License | Status |
|---|---:|---|---|---|
| Arabic | 817 (14 categories: language, general knowledge, capitals, mathematics, animals, plants, science, countries, geography, professions, technology, Saudi Arabia, literature, history) | written for this project in the previous phase (`clue_data.py`) | project-original (owner) | structurally valid; clue semantics not independently reviewed |
| English | 175 (math, programming, computing, science, general) | written for V2 (`data/source/dictionaries/en-clues.source.json`) | project-original (owner) | same |
Entry fields: id, word (displayed spelling), normalized, language, length, clue, category (+ Arabic/English category labels for Arabic), difficulty (length heuristic: ≤4→1, 5–6→2, 7–8→3, ≥9→4), source, license, verificationStatus. Build: `scripts/data/build_dictionaries.py`.

## Arabic normalization (grid form only; displayed spelling never changes)
Remove harakat/tanween/shadda/sukun/dagger alif and tatweel; أ إ آ ٱ → ا; keep ء ؤ ئ ة ى distinct; remove spaces/hyphens in multi-word answers (clue shows word count); map Persian look-alikes ی ک ە ۀ; reject digits/Latin. Tests cover hamza, alif, taa marbuta, alif maqsura, diacritics, tatweel, multi-word.

## Generator (`crossword@2.1.0`)
Free-form criss-cross: longest words first (each word's length plus one random jitter of up to ±1.5, drawn before
sorting with a total order — 2.1.0, D-69; 2.0.0 used a random sort comparator whose result depended on the browser's
sort implementation and is kept only to rebuild crosswords recorded with it), best intersection placement, adjacency rules, bounding box per level (L1 9×9 6–8 words … L5 15×15 16–22 words), 40 attempts, best kept. Numbering: rows top→bottom, columns from the reading start side.
Independent validation: every maximal run ≥ 2 is a placed word, intersections consistent, connected, numbering recomputed, no repeated answer. **Semantic uniqueness of natural-language clues is not verified** (displayed to the user).

## Open decisions
Quantity targets beyond 3.0.
