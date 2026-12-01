import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
for (const f of [
  'node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-400-normal.woff2',
  'node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-400-normal.woff',
]) {
  try {
    const font = fontkit.create(readFileSync(f));
    const run = font.layout('كتب');
    console.log(
      f.slice(-6),
      'glyphs',
      run.glyphs.map((g) => g.id + ':' + (g.codePoints || []).join(',')).join(' '),
      'dir',
      run.direction,
    );
    const run2 = font.layout('ب');
    console.log(
      ' isolated beh id',
      run2.glyphs[0].id,
      ' in-word ids show shaping:',
      run.glyphs.map((g) => g.id),
    );
  } catch (e) {
    console.log(f.slice(-6), 'ERR', e.message);
  }
}
