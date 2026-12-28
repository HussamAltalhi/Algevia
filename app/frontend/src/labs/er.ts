// B07: a small entity–relationship schema from typed parts, and the relations that follow from it. The mapping itself is
// the one of the exercises (CS17, mapSchema); here only names that would occur twice in a relation are made different.
import { mapSchema, type ErData } from '../engines/cs/p/er.ts';
import type { Bi } from '../learn/types.ts';

export interface EntText {
  name: string;
  key: string;
  attrs: string;
  multi: string;
  /** a weak entity type: the name of its owner; empty for a strong one */
  owner: string;
}
export interface RelText {
  name: string;
  l: string;
  r: string;
  /** min and max: 01, 11, 0N, 1N */
  lm: string;
  rm: string;
  attrs: string;
}
export interface ErText {
  ents: EntText[];
  rels: RelText[];
}
export const MAX_ENTS = 6;
export const MAX_RELS = 6;
export const MM = ['01', '11', '0N', '1N'];
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,14}$/;
const words = (s: string) =>
  s
    .slice(0, 300)
    .split(/[\s,;،؛]+/)
    .filter(Boolean);

export interface Attribute {
  n: string;
  pk: boolean;
  /** the entity type a foreign key points to */
  ref?: string;
}
export interface Relation {
  name: string;
  from: 'strong' | 'weak' | 'bridge' | 'multi';
  attrs: Attribute[];
}
export type ErResult = { ok: true; data: ErData; relations: Relation[]; holder: string[] } | { ok: false; say: Bi };
const no = (en: string, ar: string): ErResult => ({ ok: false, say: { en, ar } });
const badAttr = (name: string, a: string) =>
  no(
    `${name}: “${a.slice(0, 20)}” is not a possible attribute name.`,
    `${name}: لا يصلح «${a.slice(0, 20)}» اسمًا لسمة.`,
  );
const twice = (name: string) => no(`The name ${name} occurs twice.`, `الاسم ${name} مكرر.`);

export function readEr(t: ErText): ErResult {
  const seen = new Set<string>();
  for (const [i, e] of t.ents.entries()) {
    const name = e.name.trim();
    if (!NAME.test(name))
      return no(
        `Entity type ${i + 1}: the name starts with a Latin letter; letters, digits or _ follow (at most 15 characters).`,
        `نوع الكيان رقم ${i + 1}: يبدأ الاسم بحرف لاتيني، ثم حروف أو أرقام أو _ (15 رمزًا على الأكثر).`,
      );
    if (seen.has(name.toLowerCase())) return twice(name);
    seen.add(name.toLowerCase());
    if (!e.key.trim()) return no(`${name} needs a key.`, `يحتاج ${name} إلى مفتاح.`);
    const own = [e.key.trim(), ...words(e.attrs), ...words(e.multi)];
    const wrong = own.find((a) => !NAME.test(a));
    if (wrong !== undefined) return badAttr(name, wrong);
    if (own.length > 8) return no(`${name} has more than 8 attributes.`, `للنوع ${name} أكثر من 8 سمات.`);
    if (new Set(own.map((a) => a.toLowerCase())).size < own.length)
      return no(`${name} has the same attribute twice.`, `في ${name} سمة مكررة.`);
    if (e.owner && words(e.multi).length)
      return no(
        `${name}: multivalued attributes are covered only for entity types with a key of their own.`,
        `${name}: السمات متعددة القيم مدعومة هنا لأنواع الكيانات ذات المفتاح المستقل فقط.`,
      );
  }
  const strong = t.ents.filter((e) => !e.owner).map((e) => e.name.trim());
  for (const e of t.ents)
    if (e.owner && !strong.includes(e.owner))
      return no(
        `The owner of ${e.name.trim()} must be an entity type with a key of its own.`,
        `يجب أن يكون مالك ${e.name.trim()} نوع كيان له مفتاح مستقل.`,
      );
  for (const [i, r] of t.rels.entries()) {
    const name = r.name.trim();
    if (!NAME.test(name))
      return no(
        `Relationship ${i + 1} needs a name in Latin letters.`,
        `يحتاج الارتباط رقم ${i + 1} إلى اسم بحروف لاتينية.`,
      );
    if (seen.has(name.toLowerCase())) return twice(name);
    seen.add(name.toLowerCase());
    if (!strong.includes(r.l) || !strong.includes(r.r))
      return no(
        `${name} must connect two entity types with keys of their own.`,
        `يجب أن يصل ${name} بين نوعي كيانات لكل منهما مفتاح مستقل.`,
      );
    if (r.l === r.r)
      return no(
        `${name} connects ${r.l} with itself. Such relationships are not covered here.`,
        `يصل ${name} النوع ${r.l} بنفسه. وهذه الارتباطات غير مدعومة هنا.`,
      );
    const own = words(r.attrs);
    const wrong = own.find((a) => !NAME.test(a));
    if (wrong !== undefined) return badAttr(name, wrong);
    if (own.length > 4) return no(`${name} has more than 4 attributes.`, `للارتباط ${name} أكثر من 4 سمات.`);
    if (!MM.includes(r.lm) || !MM.includes(r.rm))
      return no(`${name}: choose min and max.`, `${name}: اختر الحد الأدنى والحد الأعلى.`);
  }
  const data: ErData = {
    kind: 'mappingTable',
    ents: t.ents
      .filter((e) => !e.owner)
      .map((e) => ({ n: e.name.trim(), k: e.key.trim(), a: words(e.attrs), mv: words(e.multi) })),
    weak: t.ents
      .filter((e) => e.owner)
      .map((e) => ({ n: e.name.trim(), k: e.key.trim(), a: words(e.attrs), o: e.owner })),
    rels: t.rels.map((r) => ({ n: r.name.trim(), l: r.l, r: r.r, lm: r.lm, rm: r.rm, a: words(r.attrs) })),
  };
  const { relations, holder } = mapSchema(data);
  const out = relations.map((x) => named(x, data, holder));
  for (const r of out) {
    const low = r.attrs.map((a) => a.n.toLowerCase());
    const again = low.find((a, i) => low.indexOf(a) < i);
    if (again !== undefined)
      return no(
        `The relation ${r.name} would have the column ${again} twice. Rename one of them.`,
        `سيتكرر العمود ${again} في الجدول ${r.name}. غيّر أحد الاسمين.`,
      );
  }
  const all = out.map((r) => r.name.toLowerCase());
  const same = all.find((a, i) => all.indexOf(a) < i);
  if (same !== undefined) return twice(same);
  return { ok: true, data, relations: out, holder };
}

/** Adds to every foreign key the entity type it points to. A foreign key or relationship attribute whose name is taken
 *  gets the name of its relationship (or of the entity type) in front. */
function named(x: ReturnType<typeof mapSchema>['relations'][number], d: ErData, holder: string[]): Relation {
  // the origin of every added column, in the order in which mapSchema adds them
  const origin: { ref?: string; prefix: string }[] = [];
  if (x.rule === 'strong')
    d.rels.forEach((r, i) => {
      if (holder[i] !== x.name) return;
      origin.push({ ref: r.l === x.name ? r.r : r.l, prefix: r.n }, ...r.a.map(() => ({ prefix: r.n })));
    });
  if (x.rule === 'weak') {
    const o = d.weak.find((w) => w.n === x.name)!.o;
    origin.push({ ref: o, prefix: o });
  }
  if (x.rule === 'bridge') {
    const r = d.rels.find((q) => q.n === x.name)!;
    origin.push({ ref: r.l, prefix: r.l }, { ref: r.r, prefix: r.r }, ...r.a.map(() => ({ prefix: r.n })));
  }
  if (x.rule === 'multi') {
    const e = d.ents.find((q) => q.mv.some((m) => `${q.n}_${m}` === x.name))!;
    origin.push({ ref: e.n, prefix: e.n });
  }
  // added columns stand at the end of a strong relation and at the start of the others
  const first = x.rule === 'strong' ? x.attrs.length - origin.length : 0;
  const low = x.attrs.map((a) => a.n.toLowerCase());
  return {
    name: x.name,
    from: x.rule,
    attrs: x.attrs.map((a, i) => {
      const o = origin[i - first];
      if (!o) return { n: a.n, pk: a.pk };
      const taken = low.filter((n) => n === a.n.toLowerCase()).length > 1;
      return { n: taken ? `${o.prefix}_${a.n}` : a.n, pk: a.pk, ...(o.ref ? { ref: o.ref } : {}) };
    }),
  };
}
export const relationText = (r: Relation) =>
  `${r.name}(${r.attrs.map((a) => a.n + (a.ref ? ` -> ${a.ref}` : '')).join(', ')})`;
/** The ratio left : right, read from the two maxima. */
export const ratioText = (r: { lm: string; rm: string }) =>
  r.lm[1] === '1' ? (r.rm[1] === '1' ? '1:1' : 'N:1') : r.rm[1] === '1' ? '1:N' : 'M:N';
