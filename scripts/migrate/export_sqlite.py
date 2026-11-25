"""Isolated legacy-migration tool: export SQLite databases to JSON Lines (read-only on sources).

Usage:  python -I scripts/migrate/export_sqlite.py <db-path> <out-dir>

For every table it writes <table>.jsonl (one JSON object per row, original column names and values),
then re-reads the output and verifies record counts and a per-table content hash computed identically
from the source rows and from the exported rows. A manifest.json records schemas, counts and hashes.
sqlite3 is used ONLY here (legacy read), never by the application runtime.
"""
import hashlib
import json
import os
import sqlite3
import sys


def row_digest(h, row):
    h.update(json.dumps(row, ensure_ascii=False, sort_keys=True).encode("utf-8"))
    h.update(b"\n")


def main(db_path, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    src = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    src.row_factory = sqlite3.Row
    tables = src.execute("select name, sql from sqlite_master where type='table' order by name").fetchall()
    manifest = {"source": os.path.basename(db_path), "source_sha256": sha256_file(db_path), "tables": []}
    ok = True
    for t in tables:
        name, sql = t["name"], t["sql"]
        cols = [c[1] for c in src.execute(f"pragma table_info([{name}])")]
        pk = [c[1] for c in sorted(src.execute(f"pragma table_info([{name}])"), key=lambda c: c[5]) if c[5]]
        order = ", ".join(f"[{c}]" for c in (pk or ["rowid"]))
        h_src = hashlib.sha256()
        n_src = 0
        path = os.path.join(out_dir, f"{name}.jsonl")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            for r in src.execute(f"select * from [{name}] order by {order}"):
                row = {c: r[c] for c in cols}
                row_digest(h_src, row)
                n_src += 1
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
        h_out = hashlib.sha256()
        n_out = 0
        with open(path, encoding="utf-8") as f:
            for line in f:
                row_digest(h_out, json.loads(line))
                n_out += 1
        match = n_src == n_out and h_src.hexdigest() == h_out.hexdigest()
        ok &= match
        manifest["tables"].append({
            "table": name, "schema": sql, "columns": cols, "records": n_src, "exported_records": n_out,
            "content_sha256": h_src.hexdigest(), "export_content_sha256": h_out.hexdigest(),
            "file": f"{name}.jsonl", "file_sha256": sha256_file(path), "verified": match,
        })
        print(f"{name}: {n_src} rows -> {n_out} rows  {'OK' if match else 'MISMATCH'}")
    manifest["verified"] = ok
    with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    src.close()
    return 0 if ok else 1


def sha256_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
