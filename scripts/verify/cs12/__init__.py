"""Computer Science dataset 1.2.0 (Algevia 3.5 Release P, D-78): one module per category, found automatically.

Each module `csNN.py` defines
  CID    — the category id, e.g. "CS17";
  KINDS  — every step kind its records may use;
  expect(ex) -> (question TeX, answer value, expected steps) — re-derived from `data` with the standard library only
                (sqlite3 in memory for SQL); the answer value is the whole `answer.value` object, e.g.
                {"value": 3}, {"sequence": [...]} or {"form": {...}};
  chk(ex)    — an independent check of the stored answer (a different algorithm, brute force, sqlite3, …).
steps_cs12.py compares records with expect(); cs12_checks.py runs chk().
"""
import importlib
import pkgutil
import re


def modules():
    names = sorted(m.name for m in pkgutil.iter_modules(__path__) if re.fullmatch(r"cs\d\d", m.name))
    return [importlib.import_module(f"{__name__}.{n}") for n in names]
