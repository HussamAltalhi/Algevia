"""Independent answer checks for the Computer Science dataset 1.2.0 (Algevia 3.5 Release P, D-78): CS17 onwards.
One `chk(ex)` per category module in scripts/verify/cs12/ — a different algorithm, brute force or sqlite3 in memory;
it raises when the stored answer is wrong."""
import cs12

CHECKS = {m.CID: m.chk for m in cs12.modules()}
