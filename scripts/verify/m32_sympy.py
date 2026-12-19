"""Independent answer checks for the mathematics extension dataset 3.2.0 (Algevia 3.5 Release O, D-77).

Each category module in scripts/verify/m32/ has a `chk` that computes the answer from the record's structured `data`
by a route other than the worked steps (Python's statistics module, SymPy, brute force) and compares it with the
stored answer form, which forms.py turns into a SymPy number without parsing any text.
"""
import m32

CHECKS = {m.CID: m.chk for m in m32.modules()}
