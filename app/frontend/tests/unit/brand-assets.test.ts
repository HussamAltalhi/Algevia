// AUD-028: the brand assets the manifest and index.html point to exist, are PNGs of the stated size, and are the ones
// the public-artifact audit allows by name.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const FRONT = resolve(import.meta.dirname, '../..');
const pub = (f: string) => readFileSync(resolve(FRONT, 'public', f));
/** Width and height from a PNG's IHDR chunk (null when the bytes are not a PNG). */
const pngSize = (b: Buffer) =>
  b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) &&
  b.subarray(12, 16).toString() === 'IHDR'
    ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
    : null;

describe('AUD-028 brand assets', () => {
  const manifest = JSON.parse(pub('manifest.webmanifest').toString()) as {
    icons: { src: string; sizes: string; type: string; purpose: string }[];
  };

  it('every PNG icon in the manifest exists with the size it declares; 192 and 512 for "any" and "maskable"', () => {
    const png = manifest.icons.filter((i) => i.type === 'image/png');
    for (const i of png) {
      const [w, h] = i.sizes.split('x').map(Number);
      expect(pngSize(pub(i.src)), i.src).toEqual({ w, h });
    }
    for (const purpose of ['any', 'maskable'])
      for (const size of ['192x192', '512x512'])
        expect(
          png.some((i) => i.purpose === purpose && i.sizes === size),
          `${purpose} ${size}`,
        ).toBe(true);
    expect(manifest.icons.some((i) => i.src === 'icon.svg')).toBe(true); // the vector mark stays first
  });

  it('index.html links the Apple touch icon (180) and a 1200 × 630 link-preview image', () => {
    const html = readFileSync(resolve(FRONT, 'index.html'), 'utf8');
    expect(html).toContain('rel="apple-touch-icon" href="./apple-touch-icon.png"');
    expect(pngSize(pub('apple-touch-icon.png'))).toEqual({ w: 180, h: 180 });
    expect(html).toContain('property="og:image" content="%SITE%og-image.png"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(pngSize(pub('og-image.png'))).toEqual({ w: 1200, h: 630 });
  });

  it('the public-artifact audit allows exactly these PNGs, by name', () => {
    const audit = readFileSync(resolve(FRONT, 'scripts/audit-public.ts'), 'utf8');
    const listed = [...audit.matchAll(/'([a-z-]+(?:-\d+)?\.png)'/g)].map((m) => m[1]).sort();
    const used = [
      ...manifest.icons.filter((i) => i.type === 'image/png').map((i) => i.src),
      'apple-touch-icon.png',
      'og-image.png',
    ].sort();
    expect(listed).toEqual(used);
  });
});
