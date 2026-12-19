# Computer Science dataset 1.2.0 (`algevia-cs-12`, Algevia 3.5 Release P, D-78)

Thirteen categories, CS17–CS29, 1,000 exercises each (200 per level): 13,000 in total, in
`app/frontend/public/data/cs-12/` with their own root manifest (`kind: domain`, `domain: cs`, `answerForms: true`).
Computer Science is never counted as mathematics. Datasets 1.0.0 (CS01–CS09) and 1.1.0 (CS10–CS16) are not touched.

Engines: `app/frontend/src/engines/cs/p/` (one file per category, listed in `index.ts`). Answer formats:
`docs/ANSWER_FORMS.md` §6 (multiple selection, matching, ordering, tokens, tables, query results) plus the integer,
integer-list and single-choice answers of the earlier CS datasets. Graph and state-machine questions also carry
`data.diagram`, drawn under the question (`src/core/diagram.ts`, `src/ui/Diagram.tsx`); every vertex, edge and
transition is still listed in the question itself.

## Verification

1. **Before a record is written:** the engine's `verify` re-derives the answer by a different algorithm (named per
   category below); a record that fails is never written, and duplicates by fingerprint are dropped.
2. **Python, standard library only** (`scripts/verify/cs12/csNN.py`, sqlite3 `:memory:` for SQL):
   - `expect(ex)` rebuilds the question TeX, the whole answer value and every step (kind, parameters, TeX) from
     `data`; `verify_steps.py --root cs-12/manifest.json` compares them exactly (77,761 steps).
   - `chk(ex)` checks the answer by an independent route; `verify_corpus_sympy.py --root cs-12/manifest.json` runs it
     on every record and stamps the manifests.
3. **Unit tests:** `tests/unit/cs-12.test.ts` (every category × level: deterministic, verified, its expected answer
   assessed as correct, a tampered answer rejected, diagrams and forms readable, strings in both languages, the
   published dataset) and `tests/unit/cs-forms.test.ts` (the forms and the SQL comparison rules).

During development each category was also mutation-tested (every wrong option, swap, toggle, cell and value change
of 1,500 records rejected by both `verify` and `chk`) and hand-checked at every level.

## Categories

| Id | Category (slug) | Levels (subcategories) | Formats | Independent check |
|---|---|---|---|---|
| CS17 | ER Modelling (`er-modelling`) | L1 cardinality ratios from (min,max), total participation · L2 number of relations · L3 where each relationship is represented · L4 primary-key attributes (weak entity, M:N, multivalued) · L5 the mapping table | match, multi, number, table | a second mapping, relation by relation, and ratios read from a simulated maximal relationship set |
| CS18 | Functional Dependencies (`functional-dependencies`) | L1 implied FDs · L2 the minimal cover (only when unique) · L3 lossless join · L4 dependency preservation, lost FDs · L5 BCNF decomposition by the stated procedure | multi, choice | two-tuple semantics over every subset, the chase, projected FD sets, brute-force BCNF |
| CS19 | SQL Lab: Writing Queries (`sql-writing`) | L1 π/σ · L2 τ with ties broken, δ · L3 γ, HAVING · L4 inner and left outer joins · L5 NULLs, ∪ ∩ −, a subquery against an aggregate | query result (`rows`) | the task's relational-algebra tree evaluated record by record; Python runs the reference SELECT in sqlite3 and a separate evaluator |
| CS20 | Graph Algorithms (`graph-algorithms`) | L1 BFS order, BFS tree · L2 DFS order, discovery/finish times · L3 Kahn's order, vertices on cycles · L4 Dijkstra table and settle order · L5 Kruskal's edges, Bellman–Ford rounds | order, table, multi | Floyd–Warshall, Warshall closure, explicit-stack DFS, brute-force spanning trees, path enumeration |
| CS21 | Processes and Threads (`processes-threads`) | L1 events → five-state transitions · L2 `fork()` counts with `&&`/`\|\|` · L3 possible outputs of two threads · L4 race outcomes of load/compute/store · L5 process-state table on one CPU | match, number, multi, table | per-process execution, happens-before closure, state-space search, a second scheduler |
| CS22 | Synchronisation and Deadlock (`synchronisation`) | L1 counting semaphore value, blocked processes · L2 critical-section properties, Peterson/strict-alternation trace · L3 deadlocked processes in a resource-allocation graph · L4 Banker's Need, safety · L5 safe sequence, request outcome | number, multi, table, choice, order | a semaphore that may go negative, graph reduction vs. wait-for cycles, all 120 orders tried |
| CS23 | Routing (`routing`) | L1 longest-prefix match · L2 routing table (next hop, cost) · L3 one distance-vector update · L4 distance vectors after k rounds · L5 Dijkstra settle order, shortest-path tree | choice, table, order, multi | binary-string prefixes, Floyd–Warshall, exhaustive simple paths of bounded length |
| CS24 | Network Protocols (`network-protocols`) | L1 TCP connection segments in order · L2 sequence and acknowledgement numbers · L3 stop-and-wait / window utilisation, throughput (exact fractions) · L4 DNS resolution order, HTTP status codes · L5 TCP Tahoe/Reno congestion window | order, table, number, match | a two-endpoint TCP replay, integer bit/µs arithmetic, a resolver that only asks servers it knows, Python's `http.HTTPStatus`, an ACK-by-ACK simulation |
| CS25 | Automata II (`automata-2`) | L1 NFA run, acceptance · L2 ε-closure, ε-NFA run · L3 subset construction table, number of DFA states · L4 pushdown automaton acceptance and stack · L5 Turing machine configuration, halting | multi, choice, table, number, token | DFS over (state, position), DFA over all subsets, configuration search, a second sparse-tape simulator |
| CS26 | Formal Languages (`formal-languages`) | L1 strings a regular expression matches · L2 how many strings of length n · L3 a leftmost derivation (form after k steps, order) · L4 CNF grammar membership · L5 Chomsky classes of languages and grammars | multi, number, token, order, match, choice | Brzozowski derivatives (generator: end-position sets), Python `re.fullmatch`, parse-tree counting, enumeration of derivations, Myhill–Nerode signatures |
| CS27 | Programming Fundamentals (`programming-fundamentals`) | L1 precedence, short-circuit evaluation · L2 block and function scope · L3 pass by value vs. by reference, array aliasing · L4 recursion: calls, value, call/return order · L5 type errors, expression types | number, list, table, order, multi, match | the rendered code parsed and run by a separate line interpreter; Python's own parser and interpreter (never `eval`) |
| CS28 | Software Design Principles (`design-principles`) | L1 SOLID · L2 eight design patterns · L3 coupling and cohesion types and their order · L4 facts about a class diagram · L5 refactorings for code smells | match, choice, order, multi | separate rule tables (no other option may also fit), reachability for orders, Floyd–Warshall for class facts |
| CS29 | Software Testing (`software-testing`) | L1 equivalence partitions · L2 boundary values · L3 statement/branch coverage (exact percentages), minimum branch tests · L4 decision tables · L5 tests that kill a mutant, mutation score | number, multi, list, table | integer scans, jump code on a stack machine, the program run as shown |

## Conventions stated in the instructions

- **CS17:** (min,max) beside an entity type counts the relationship instances each of its entities takes part in.
- **CS19:** π, σ, ⋈, ⟕, × and γ keep duplicates; δ, ∪, ∩ and − return distinct rows; a comparison with NULL is never
  true; column names do not matter, their order does; row order matters only under τ.
- **CS20:** ties go to alphabetical order; Bellman–Ford relaxes edges in place, in the listed order.
- **CS22:** a counting semaphore never goes negative; blocked processes wait in FIFO order.
- **CS24:** slow start `min(2·cwnd, ssthresh)`, +1 in congestion avoidance, `ssthresh = max(⌊cwnd/2⌋, 2)` after a loss.
- **CS27/CS29:** a small pseudo-language with integer `div`/`mod`, stated precedence and short-circuit `and`/`or`.

## Rebuilding

`node scripts/build-ext.ts --dataset cs12` (deterministic, about 5 s), then both Python verifiers with
`--root cs-12/manifest.json` (`--stamp` on the SymPy verifier). Only on purpose.
