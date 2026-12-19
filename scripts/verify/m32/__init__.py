"""Mathematics extension dataset 3.2.0 (Algevia 3.5 Release O, D-77): one module per category, found automatically.

Each module `cNN.py` defines
  CID    — the category id, e.g. "C24";
  KINDS  — every step kind its records may use;
  expect(ex) -> (question TeX, answer form, expected steps) — re-derived from `data` with the standard library only;
  chk(ex)    — an independent check of the stored answer (SymPy, Python's statistics module, brute force, …).
steps_m32.py compares records with expect(); m32_sympy.py runs chk().
"""
import importlib
import pkgutil
import re


def modules():
    names = sorted(m.name for m in pkgutil.iter_modules(__path__) if re.fullmatch(r"c\d\d", m.name))
    return [importlib.import_module(f"{__name__}.{n}") for n in names]
