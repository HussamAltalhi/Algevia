// O-09 / CL-004: identifiers and clocks for personal records (docs/cloud/OFFLINE_SYNC.md §3).
// ULID = 48-bit millisecond time + 80 random bits (crypto.getRandomValues), Crockford base 32, 26 characters. Within
// one millisecond the random part is incremented, so ids made by one tab sort in creation order (outbox order).

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;

let lastTime = -1;
let lastRandom: number[] = [];

function encodeTime(ms: number): string {
  let s = '';
  for (let i = 0; i < 10; i++) {
    s = CROCKFORD[ms % 32]! + s;
    ms = Math.floor(ms / 32);
  }
  return s;
}

function randomDigits(): number[] {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b % 32);
}

function increment(d: number[]): number[] {
  const out = [...d];
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i]! < 31) {
      out[i]!++;
      return out;
    }
    out[i] = 0;
  }
  return randomDigits(); // overflow of 80 bits within one millisecond: practically impossible
}

/** A new ULID, monotonic within this tab. */
export function ulid(now = Date.now()): string {
  if (now <= lastTime) {
    lastRandom = increment(lastRandom);
  } else {
    lastTime = now;
    lastRandom = randomDigits();
  }
  return encodeTime(lastTime) + lastRandom.map((d) => CROCKFORD[d]).join('');
}

let lastChange = 0;
/**
 * `changed_at` for a local edit: the wall clock, but strictly increasing within this tab, so two quick edits of the
 * same record from this device never share a timestamp (the server breaks ties by device id only).
 */
export function changeTime(now = Date.now()): number {
  lastChange = Math.max(now, lastChange + 1);
  return lastChange;
}
