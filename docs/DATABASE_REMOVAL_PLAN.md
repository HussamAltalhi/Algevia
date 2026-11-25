# Database Removal Plan

| Step | Status |
|---|---|
| Locate databases (2 SQLite files in archive) | done |
| Identify dependents (legacy `rdb.py`, `cluedb.py`, research scripts) | done — all archived, none used by V2 |
| Record schemas, tables, counts | done — `data/private/legacy-migration/*/manifest.json` |
| Verified backups | done — baseline zip + SHA-256 list |
| Export to JSON with count + content-hash comparison | done — all tables match |
| File-based replacement | done — dictionaries JSON, bibliography JSON/CSV, research JSONL |
| Confirm app has no DB dependency | done — dependency inventory, unit test on `public/` |
| Delete legacy database files | **not done — requires owner approval** (not needed for operation) |
Report: `reports/database-migration-report.md`.
