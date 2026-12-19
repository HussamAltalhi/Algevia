"""Build the public crossword dictionaries (JSON) from project-original sources.

Sources:
  - archive/legacy-9999/14_Databases/arabic_clues.json  (817 Arabic entries written for this project in the
    previous session; see legacy studio/puzzles/clue_data.py header). Read-only.
  - data/source/dictionaries/en-clues.source.json         (English entries written for Algevia V2).
  Version 3.0 (Algevia 3.0, AUD-029, D-69), built on top of 2.0:
  - data/source/dictionaries/corrections-3.json          (reviewed fixes to 2.0 entries, by id, each with a reason)
  - data/source/dictionaries/ar-3.additions.source.json  (new original Arabic entries, new themes)
  - data/source/dictionaries/en-3.additions.source.json  (new original English entries, theme labels)
Output:
  - app/frontend/public/data/dictionaries/ar.json, en.json        (version 2.0, frozen: stored puzzles replay from it)
  - app/frontend/public/data/dictionaries/ar-3.json, en-3.json    (version 3.0, used for new puzzles)
  - app/frontend/public/data/dictionaries/manifest.json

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


SRC = os.path.join(ROOT, "data", "source", "dictionaries")
REVIEWED = "structural-valid; clue reviewed 2026-12-19 (AUD-029: model-assisted review, findings checked by hand)"
AUTHORED = "structural-valid; clue authored and reviewed 2026-12-19 (AUD-029)"
AR_PREFIX = re.compile("^(?:[وفبلك]?ال|[وفبلك])")


def leaks(lang, answer_norm, clue):
    """True when the clue spells out its own answer (a whole word, or for English a word starting with it)."""
    if lang == "en":
        words = re.findall(r"[A-Z]+", norm_en_words(clue))
        return any(w == answer_norm or (len(answer_norm) >= 4 and w.startswith(answer_norm)) for w in words)
    words = [norm_ar(w) for w in re.split(r"[\s،,.:؛()«»\-]+", clue) if w]
    return any(w == answer_norm or AR_PREFIX.sub("", w) == answer_norm for w in words)


def norm_en_words(s):
    s = unicodedata.normalize("NFKD", s)
    return "".join(c for c in s if not unicodedata.combining(c)).upper()


def build_v3(ar2, en2, rejected):
    """Dictionary 3.0 = 2.0 with the reviewed corrections applied, plus the new original entries."""
    fixes = json.load(open(os.path.join(SRC, "corrections-3.json"), encoding="utf-8"))["corrections"]
    known = {e["id"] for e in ar2 + en2}
    missing = sorted(set(fixes) - known)
    if missing:
        raise SystemExit(f"corrections-3.json names unknown ids: {missing}")
    out = {"ar": [], "en": []}
    for lang, base in (("ar", ar2), ("en", en2)):
        for e in base:
            f = fixes.get(e["id"], {})
            if f.get("drop"):
                continue
            e = dict(e, verificationStatus=REVIEWED)
            if "clue" in f:
                e["clue"] = f["clue"]
            if "word" in f:
                n = norm_ar(f["word"]) if lang == "ar" else norm_en(f["word"])
                if n != e["normalized"]:
                    raise SystemExit(f"{e['id']}: corrected word {f['word']} changes the grid form {e['normalized']} -> {n}")
                e["word"] = f["word"]
            out[lang].append(e)
    # English: theme labels for every category (2.0 had only the category key)
    en_src = json.load(open(os.path.join(SRC, "en-3.additions.source.json"), encoding="utf-8"))
    labels = en_src["labels"]
    for e in out["en"]:
        e["categoryEn"], e["categoryAr"] = labels[e["category"]]
    seen = {"ar": {e["normalized"] for e in out["ar"]}, "en": {e["normalized"] for e in out["en"]}}
    counters = {}
    for cat, items in en_src["categories"].items():
        if cat not in labels:
            raise SystemExit(f"en-3: category {cat} has no label")
        start = sum(1 for e in en2 if e["category"] == cat)
        for word, clue in items:
            n = norm_en(word)
            if not re.fullmatch(r"[A-Z]{2,}", n) or n in seen["en"]:
                rejected.append({"word": word, "reason": "3.0: invalid or duplicate"})
                continue
            seen["en"].add(n)
            counters[cat] = counters.get(cat, start) + 1
            out["en"].append({
                "id": f"EN-{cat}-{counters[cat]:03d}", "word": word, "normalized": n, "language": "en", "length": len(n),
                "clue": clue, "category": cat, "categoryEn": labels[cat][0], "categoryAr": labels[cat][1],
                "difficulty": diff(len(n)), "source": en_src["source"], "license": en_src["license"], "verificationStatus": AUTHORED,
            })
    ar_src = json.load(open(os.path.join(SRC, "ar-3.additions.source.json"), encoding="utf-8"))
    nxt = max(int(e["id"][5:]) for e in ar2) + 1
    for cat, block in ar_src["categories"].items():
        for word, clue in block["items"]:
            n = norm_ar(word)
            if len(n) < 2 or any(c not in AR_LETTERS for c in n) or n in seen["ar"]:
                rejected.append({"word": word, "reason": "3.0: invalid letters or an answer 2.0 already has"})
                continue
            seen["ar"].add(n)
            out["ar"].append({
                "id": f"AR-CL{nxt:04d}", "word": word, "normalized": n, "language": "ar", "length": len(n), "clue": clue,
                "category": cat, "categoryAr": block["labelAr"], "categoryEn": block["labelEn"], "difficulty": diff(len(n)),
                "source": ar_src["source"], "license": ar_src["license"], "verificationStatus": AUTHORED,
            })
            nxt += 1
    bad = [f"{e['id']} {e['word']}: {e['clue']}" for lang in out for e in out[lang] if leaks(lang, e["normalized"], e["clue"])]
    if bad:
        raise SystemExit("3.0 clues that contain their own answer:\n  " + "\n  ".join(bad))
    return out["ar"], out["en"]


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
        manifest["dictionaries"].append({"language": name, "file": f"{name}.json", "entries": len(data), "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(), "version": "2.0"})
    ar3, en3 = build_v3(ar, en, rejected)
    for name, data in (("ar", ar3), ("en", en3)):
        path = os.path.join(OUT, f"{name}-3.json")
        raw = json.dumps({"language": name, "entries": data}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        open(path, "wb").write(raw)
        manifest["dictionaries"].append({"language": name, "file": f"{name}-3.json", "entries": len(data), "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(), "version": "3.0"})
    manifest["rejected"] = rejected
    json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("2.0: ar", len(ar), "en", len(en), "| 3.0: ar", len(ar3), "en", len(en3), "| rejected", len(rejected))
    for r in rejected:
        print("  rejected:", r)
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
