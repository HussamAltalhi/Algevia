// Algevia 4.0 Release T (A03, A07, A08): the prerequisite graph of the concepts. The validator refuses cycles, so every
// walk here ends; the walks still guard themselves, because the content is data. Rules: docs/ASSESSMENT.md §23.
import type { PubConcept } from './types.ts';

export type ConceptMap = Map<string, PubConcept>;
export const conceptMap = (all: { concepts: PubConcept[] }[]): ConceptMap =>
  new Map(all.flatMap((r) => r.concepts.map((c) => [c.id, c] as const)));

/** Everything the given concepts rest on, prerequisites first (the given concepts are not in the list). */
export function prerequisitesOf(m: ConceptMap, ids: readonly string[]): PubConcept[] {
  const seen = new Set<string>();
  const out: PubConcept[] = [];
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const c = m.get(id);
    if (!c) return;
    c.requires.forEach(visit);
    if (!ids.includes(id)) out.push(c);
  };
  ids.forEach(visit);
  return out;
}

/**
 * What is known about a concept, from records only:
 *   practised  independent correct answers in an exercise category that tests it (mastery "proficient" or "strong")
 *   checked    the knowledge check of its lesson was answered correctly at the first try
 *   read       its lesson was marked as finished: reading, not proof of understanding
 *   assumed    school knowledge that no lesson teaches; nothing is recorded about it
 *   none       nothing is recorded
 */
export type Evidence = 'practised' | 'checked' | 'read' | 'assumed' | 'none';
export interface Records {
  /** category → mastery level, from learning/mastery.ts */
  mastery: (category: string) => string;
  checked: (lesson: string) => boolean;
  finished: (lesson: string) => boolean;
}
export function evidenceFor(c: PubConcept, r: Records): Evidence {
  if (c.evidence?.some((k) => ['proficient', 'strong'].includes(r.mastery(k)))) return 'practised';
  if (c.lesson && r.checked(c.lesson)) return 'checked';
  if (c.lesson && r.finished(c.lesson)) return 'read';
  return c.assumed ? 'assumed' : 'none';
}
/** The lessons to study first: those of required concepts without any record, prerequisites first. */
export function studyFirst(m: ConceptMap, teaches: readonly string[], r: Records): string[] {
  const lessons = prerequisitesOf(m, teaches)
    .filter((c) => c.lesson && evidenceFor(c, r) === 'none')
    .map((c) => c.lesson!);
  const own = new Set(teaches.map((x) => m.get(x)?.lesson));
  return [...new Set(lessons)].filter((l) => !own.has(l));
}

// ------------------------------------------------------------------ learning paths

/** The next lesson of a path: the first that is not finished. Null when all are. */
export const nextInPath = (lessons: readonly string[], finished: (l: string) => boolean): string | null =>
  lessons.find((l) => !finished(l)) ?? null;
/** Where the optional diagnostic suggests to start: the first lesson whose question was not answered correctly. */
export const suggestedStart = (lessons: readonly string[], correct: ReadonlySet<string>): string | null =>
  lessons.find((l) => !correct.has(l)) ?? null;

// ------------------------------------------------------------------ drawing

export interface MapSize {
  /** width of a concept, of the lane of a passing arrow, and the space between them */
  node: number;
  lane: number;
  gap: number;
}
export interface MapNode {
  id: string;
  /** 0 = needs nothing on this map */
  layer: number;
  /** left edge */
  x: number;
}
export interface MapEdge {
  from: string;
  to: string;
  /** centres of the lanes in the layers between the two, so that an arrow never runs behind another concept */
  via: number[];
}
/** Layers by longest chain of prerequisites; within a layer near what a concept needs and what needs it. */
export function layoutMap(
  m: ConceptMap,
  ids: readonly string[],
  size: MapSize,
): { nodes: MapNode[]; edges: MapEdge[]; width: number; layers: number } {
  const inside = [...new Set(ids.filter((x) => m.has(x)))];
  const needs = (id: string) => m.get(id)!.requires.filter((r) => inside.includes(r));
  const layer = new Map<string, number>();
  const depth = (id: string, trail: Set<string>): number => {
    const known = layer.get(id);
    if (known !== undefined) return known;
    if (trail.has(id)) return 0;
    trail.add(id);
    const d = Math.max(-1, ...needs(id).map((r) => depth(r, trail))) + 1;
    layer.set(id, d);
    return d;
  };
  for (const id of inside) depth(id, new Set());
  const layers = Math.max(-1, ...layer.values()) + 1;
  // the arrows of one concept share a lane through each layer they pass: "id#layer"
  const lane = (id: string, l: number) => (l === layer.get(id) ? id : `${id}#${l}`);
  const rows: string[][] = Array.from({ length: layers }, () => []);
  for (const id of inside) rows[layer.get(id)!].push(id);
  const links: [string, string][] = [];
  const last = new Map<string, number>();
  for (const id of inside)
    for (const r of needs(id)) {
      for (let l = (last.get(r) ?? layer.get(r)!) + 1; l < layer.get(id)!; l++) {
        rows[l].push(lane(r, l));
        links.push([lane(r, l - 1), lane(r, l)]);
        last.set(r, l);
      }
      links.push([lane(r, layer.get(id)! - 1), id]);
    }
  const wide = (k: string) => (k.includes('#') ? size.lane : size.node);
  const rowWidth = (row: string[]) => row.reduce((n, k) => n + wide(k) + size.gap, -size.gap);
  const width = Math.max(0, ...rows.map(rowWidth));
  const centre = new Map<string, number>();
  const spread = (row: string[]) => {
    let x = (width - rowWidth(row)) / 2;
    for (const k of row) {
      centre.set(k, x + wide(k) / 2);
      x += wide(k) + size.gap;
    }
  };
  rows.forEach(spread);
  const arrange = (l: number, towards: 0 | 1) => {
    const mean = (k: string) => {
      const c = links.flatMap((e) => (e[1 - towards] === k ? [centre.get(e[towards])!] : []));
      return c.length ? c.reduce((a, b) => a + b, 0) / c.length : centre.get(k)!;
    };
    rows[l] = rows[l]
      .map((k, i) => ({ k, i, at: mean(k) }))
      .sort((a, b) => a.at - b.at || a.i - b.i)
      .map((e) => e.k);
    spread(rows[l]);
  };
  for (let round = 0; round < 4; round++) {
    for (let l = 1; l < layers; l++) arrange(l, 0);
    for (let l = layers - 2; l >= 0; l--) arrange(l, 1);
  }
  return {
    width,
    layers,
    nodes: rows.flatMap((row, l) =>
      row.flatMap((k) => (k.includes('#') ? [] : [{ id: k, layer: l, x: centre.get(k)! - size.node / 2 }])),
    ),
    edges: inside.flatMap((id) =>
      needs(id).map((r) => ({
        from: r,
        to: id,
        via: Array.from({ length: layer.get(id)! - layer.get(r)! - 1 }, (_, i) =>
          centre.get(lane(r, layer.get(r)! + 1 + i))!,
        ),
      })),
    ),
  };
}
