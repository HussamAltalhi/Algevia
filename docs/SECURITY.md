# Security and Privacy

Scope: the current static release. The optional single-owner cloud layer of owner decision O-09 (sign-in, Worker API,
D1, opt-in IndexedDB) is described in `docs/cloud/SECURITY_AND_PRIVACY.md` and `docs/cloud/AUTHENTICATION.md`; it is
in production since D-61 and off until the owner signs in. Every statement below stays true without it.

- No accounts, no telemetry, no external requests at runtime (E2E asserts zero non-local requests on the Typography page).
- Production CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' (KaTeX inline styles); font-src 'self' data:; img-src 'self' data: blob:; frame-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'self'`.
- KaTeX with `trust` refusing every trusted command except `\htmlClass{math-sys}` (marks systems of equations for CSS; D-44), `maxSize`, `maxExpand`; data never inserted as raw HTML except KaTeX output.
- Imports: 25 MB limit, `format`/`schemaVersion` checks, per-record validation, `__proto__`/`constructor`/`prototype` keys dropped; settings sanitized field by field.
- Imported exercises are not trusted (AUD-012): each record must be identical to the published corpus record or to its regeneration from its seed, otherwise the whole file is refused; the file's own `verification` claim is ignored. Offline, the independent verifier recomputes the answer and the record is flagged "answer only".
- Formatted notes (Release Z, D-89): an own parser reads a small part of Markdown into data that React draws as elements; HTML stays text, links lead only to a page of the app or an https address, formulas pass the limits of the LaTeX editor and cannot define macros. The search runs in the tab: a query is not sent, stored or written into the address.
- An imported workspace file is untrusted: every entry is rebuilt by the reader of its kind, what that refuses is left out and counted, and nothing is written before the owner confirms.
- No `eval`/`Function`. What is typed is read by own bounded parsers only: answers (`src/core/expr.ts`), functions and formulas (`src/viz/expr.ts`), Boolean expressions, regular expressions (an own matcher that simulates the automaton; the browser's `RegExp` never sees a typed pattern) and LaTeX (the application's KaTeX options, no macros). Every reader limits length, depth and size.
- SQL that is typed runs in a worker on a fresh in-memory database with synthetic tables: one reading statement, 100 rows, a time limit; it has no connection to personal records or to D1 (D-73).
- Generation is bounded by attempt budgets; workers can be stopped.
- Local tools: SQLite opened read-only; library catalog guards against `..` paths; Python run with `-I`.
- Private data never in the public build: `library/`, `catalog/`, `archive/`, `backups/`, `data/private/`, `runtime/`, `temp/` are outside `app/frontend` and git-ignored; `scripts/audit-public.ts` scans the build for private paths, local Windows paths, the owner's e-mail domain, secret-like strings and CDN URLs (passed).
- Finding: `archive/legacy-9999/18_Temporary/browser_profile` is an Edge profile from the previous phase (may contain cookies/session data). Not committed, not deployed. Recommend deletion (owner approval).
- Answer hiding is a practice feature, not a security control.
