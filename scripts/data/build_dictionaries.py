"""Build the public crossword dictionaries (JSON) from project-original sources.

Sources:
  - archive/legacy-9999/14_Databases/arabic_clues.json  (817 Arabic entries written for this project in the
    previous session; see legacy studio/puzzles/clue_data.py header). Read-only.
  - data/source/dictionaries/en-clues.source.json         (English entries written for Algevia V2).
Output:
  - app/frontend/public/data/dictionaries/ar.json, en.json, manifest.json

Difficulty is a documented heuristic (answer length), NOT a measured property:
  length <= 4 -> 1, 5-6 -> 2, 7-8 -> 3, >= 9 -> 4.
Normalization here only validates; the browser applies the same policy (src/engines/puzzles/arabic.ts).
Usage: python -I scripts/data/build_dictionaries.py
"""
import hashlib
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "app", "frontend", "public", "data", "dictionaries")
AR_LETTERS = set("ابتثجحخدذرزسشصضطظعغفقكلمنهوي" + "ءؤئةى")
DIAC = re.compile("[ؐ-ًؚ-ٰٟۖ-ۭ]")
ALIF = {"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا"}
LOOK = {"ی": "ي", "ک": "ك", "ە": "ه", "ۀ": "ه"}


def norm_ar(w):
    s = DIAC.sub("", unicodedata.normalize("NFC", w)).replace("ـ", "")
    s = "".join(ALIF.get(c, LOOK.get(c, c)) for c in s)
    return re.sub(r"[\s\-‌‏‎]", "", s)


def norm_en(w):
    s = unicodedata.normalize("NFKD", w)
    s = "".join(c for c in s if not unicodedata.combining(c)).upper()
    return re.sub(r"[\s\-']", "", s)


def diff(n):
    return 1 if n <= 4 else 2 if n <= 6 else 3 if n <= 8 else 4


def main():
    os.makedirs(OUT, exist_ok=True)
    legacy = json.load(open(os.path.join(ROOT, "archive", "legacy-9999", "14_Databases", "arabic_clues.json"), encoding="utf-8"))
    ar, seen, rejected = [], set(), []
    for e in legacy:
        n = norm_ar(e["answer"])
        if len(n) < 2 or any(c not in AR_LETTERS for c in n):
            rejected.append({"id": e["id"], "answer": e["answer"], "reason": "invalid letters after normalization"})
            continue
        seen.add(n)  # duplicate answers with different clues are kept; one puzzle never repeats an answer
        if n != e["norm"]:
            rejected.append({"id": e["id"], "answer": e["answer"], "reason": f"normalization mismatch legacy={e['norm']} v2={n}"})
            continue
        ar.append({
            "id": "AR-" + e["id"], "word": e["answer"], "normalized": n, "language": "ar", "length": len(n),
            "clue": e["clue"], "category": e["category"], "categoryAr": e["category_ar"], "categoryEn": e["category_en"],
            "difficulty": diff(len(n)), "source": "algevia-legacy-original (legacy id %s)" % e["id"],
            "license": "Project-original content (owner)", "verificationStatus": "structural-valid; clue authored, semantic review pending",
        })
    src = json.load(open(os.path.join(ROOT, "data", "source", "dictionaries", "en-clues.source.json"), encoding="utf-8"))
    en, seen_en = [], set()
    for cat, items in src["categories"].items():
        for i, (word, clue) in enumerate(items):
            n = norm_en(word)
            if not re.fullmatch(r"[A-Z]{2,}", n) or n in seen_en:
                rejected.append({"word": word, "reason": "invalid or duplicate"})
                continue
            seen_en.add(n)
            en.append({
                "id": f"EN-{cat}-{i + 1:03d}", "word": word.title() if cat == "general" else word, "normalized": n, "language": "en",
                "length": len(n), "clue": clue, "category": cat, "difficulty": diff(len(n)), "source": src["source"],
                "license": src["license"], "verificationStatus": "structural-valid; clue authored, semantic review pending",
            })
    manifest = {"schemaVersion": "2.0", "dictionaries": []}
    for name, data in (("ar", ar), ("en", en)):
        path = os.path.join(OUT, f"{name}.json")
        raw = json.dumps({"language": name, "entries": data}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        open(path, "wb").write(raw)
        manifest["dictionaries"].append({"language": name, "file": f"{name}.json", "entries": len(data), "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()})
    manifest["rejected"] = rejected
    json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("ar", len(ar), "en", len(en), "rejected", len(rejected))
    for r in rejected:
        print("  rejected:", r)
    return 0


if __name__ == "__main__":
    sys.exit(main())
