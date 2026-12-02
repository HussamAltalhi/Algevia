// R-015: fontkit (as bundled by @pdf-lib/fontkit 1.1.1) crashes on a mark-attachment record whose anchor is NULL —
// "Cannot read properties of null (reading 'xCoordinate')". OpenType allows a NULL anchor (the base has no anchor
// for that mark class); HarfBuzz then treats the subtable as not applying and tries the next one. Aref Ruqaa Ink has
// such records for final "ج", so any crossword with that letter in a clue or in its answer key failed to build.
// This guard gives fontkit the same behaviour, on fontkit's own GPOS processor, without changing node_modules.

type Proc = {
  applyAnchor: (markRecord: { markAnchor?: unknown } | null, baseAnchor: unknown, baseGlyphIndex: number) => void;
  applyLookup: (lookupType: number, table: unknown) => boolean;
};
const NO_ANCHOR = Symbol('no anchor');
const patched = new WeakSet<object>();

/** Makes the font's GPOS mark attachment skip NULL anchors instead of throwing. Safe to call more than once. */
export function guardNullAnchors(font: unknown): void {
  const proc = (font as { _layoutEngine?: { engine?: { GPOSProcessor?: Proc | null } } })._layoutEngine?.engine
    ?.GPOSProcessor;
  if (!proc) return; // no GPOS table: nothing to guard
  const proto = Object.getPrototypeOf(proc) as Proc;
  if (patched.has(proto)) return;
  patched.add(proto);
  const { applyAnchor, applyLookup } = proto;
  proto.applyAnchor = function (markRecord, baseAnchor, baseGlyphIndex) {
    if (!baseAnchor || !markRecord?.markAnchor) throw NO_ANCHOR;
    return applyAnchor.call(this, markRecord, baseAnchor, baseGlyphIndex);
  };
  proto.applyLookup = function (lookupType, table) {
    try {
      return applyLookup.call(this, lookupType, table);
    } catch (e) {
      if (e === NO_ANCHOR) return false; // this subtable does not apply; the caller tries the next one
      throw e;
    }
  };
}
