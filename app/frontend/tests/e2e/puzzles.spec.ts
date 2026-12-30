// Algevia 4.0 Release Y (D-88) in the browser: the new puzzle types, staged hints, the daily pack and the puzzle
// editor (requirements F02–F10). Synthetic play only; every solution comes from the generators, run here in Node.
import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { AnagramPuzzle } from '../../src/engines/logic/anagram.ts';
import type { ArithCrossPuzzle } from '../../src/engines/logic/arithcross.ts';
import { arithHint } from '../../src/engines/logic/arithcross-hint.ts';
import { legalMoves, parseFen, uci } from '../../src/engines/logic/chess-board.ts';
import { checkChessMove } from '../../src/engines/logic/chess-judge.ts';
import type { ChessPuzzle } from '../../src/engines/logic/chess.ts';
import { ALPHABET, type CryptogramPuzzle } from '../../src/engines/logic/cryptogram.ts';
import type { MentalPuzzle } from '../../src/engines/logic/mental.ts';
import type { MinesPuzzle } from '../../src/engines/logic/mines.ts';
import { generateCrossword, type DictEntry } from '../../src/engines/puzzles/crossword.ts';
import { generateSudoku, generateSudokuBatch } from '../../src/engines/puzzles/sudoku.ts';
import type { CustomInput } from '../../src/engines/custom.ts';
import type { FutoshikiPuzzle } from '../../src/engines/logic/futoshiki.ts';
import type { NonogramPuzzle } from '../../src/engines/logic/nonogram.ts';
import { make } from '../unit/support/logic-context.ts';

type Lang = 'ar' | 'en';

/** Opens a page of the app with these settings; the storage of the test's own browser context is empty at the start. */
async function open(page: Page, hash: string, language: Lang = 'en', more: Record<string, unknown> = {}) {
  await page.addInitScript(
    (s) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('algevia:v2:settings', JSON.stringify(s));
        sessionStorage.setItem('seeded', '1');
      }
    },
    { language, ...more },
  );
  await page.goto(`./${hash}`);
}
const id = (page: Page) => page.getByTestId('logic-id');
/** A key with a letter of any language (Playwright's keyboard knows only a Latin one). */
const pressLetter = (cell: Locator, key: string) =>
  cell.dispatchEvent('keydown', { key, bubbles: true, cancelable: true });
/** Shows the solution of the puzzle in this part of the page: every player has the button, and it asks first. */
const reveal = async (area: Locator) => {
  await area.getByRole('button', { name: 'Show solution' }).click();
  await area.getByRole('group').getByRole('button', { name: 'Show solution' }).click();
};
interface Recorded {
  id: string;
  status: string;
  activity: string;
  origin?: { pack?: string };
  items: {
    completed: boolean;
    revealed: boolean;
    hints: number;
    correct: number;
    total: number;
    activeMs: number;
    again?: true;
    stopped?: 'time' | 'player';
  }[];
}
const noOverflow = async (page: Page, what: string) =>
  // not innerWidth: an emulated phone widens it when something does not fit
  expect(await page.evaluate(() => document.documentElement.scrollWidth), what).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
/** Everything in one store of the results database of this browser. */
const stored = <T>(page: Page, store: string) =>
  page.evaluate(
    (name) =>
      new Promise<T[]>((ok, no) => {
        const r = indexedDB.open('algevia-results');
        // the app makes the database with the first thing it stores; the test must not be first
        r.onupgradeneeded = () => {
          ok([]);
          r.transaction!.abort();
        };
        r.onerror = () => no(r.error);
        r.onsuccess = () => {
          const q = r.result.transaction(name).objectStore(name).getAll();
          q.onsuccess = () => {
            r.result.close();
            ok(q.result);
          };
        };
      }),
    store,
  );
/** the recorded sessions of this browser */
const sessions = (page: Page) => stored<Recorded>(page, 'sessions');
/** The same as soon as all `n` attempts are stored as completed: the page shows a result a moment before it is written. */
const finished = async (page: Page, n = 1) => {
  await expect
    .poll(async () => (await sessions(page)).map((s) => s.status))
    .toEqual(new Array<string>(n).fill('completed'));
  return sessions(page);
};

// ------------------------------------------------------------------------------- the first tap on a board (D-89)

test.describe('a quick player on a slow device', () => {
  const slow = async (page: Page) =>
    (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 6 });
  /** Taps the element in the very moment in which it appears: what the app does only after drawing has not happened yet. */
  const tapAtOnce = (selector: string) => {
    new MutationObserver((_, me) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) return;
      me.disconnect();
      const pointer = (type: string) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true }));
      pointer('pointerdown');
      el.focus();
      pointer('pointerup');
      el.click();
      document.documentElement.dataset.tapped = 'yes';
    }).observe(document, { subtree: true, childList: true });
  };
  const tapped = async (page: Page) => {
    await expect(page.locator('html')).toHaveAttribute('data-tapped', 'yes');
    await page.waitForTimeout(500); // whatever comes late has come
  };

  for (const [kind, cell] of [
    ['chess', '[data-square=d2]'],
    ['futoshiki', '[role=gridcell][data-cell="9"]'],
    ['numsearch', '[data-cell="12"]'],
    ['arithcross', '[role=gridcell][data-cell="18"]'],
  ])
    test(`${kind}: the first tap keeps its cell`, async ({ page }) => {
      await slow(page);
      await page.addInitScript(tapAtOnce, cell);
      await open(page, `#/logic?k=${kind}&l=1&s=e2e`);
      await tapped(page);
      await expect(page.locator(cell)).toBeFocused();
      if (kind === 'chess') await expect(page.locator(cell)).toHaveAttribute('aria-selected', 'true');
    });

  test('a tap in the moment in which a paused puzzle is back belongs to the same attempt', async ({ page }) => {
    const cell = (i: number) => `[role=gridcell][data-cell="${i}"]`;
    await open(page, '#/logic?k=mines&l=1&s=e2e'); // the cells 0, 2 and 5 hold no number
    await page.locator(cell(0)).click();
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
    const [before] = await sessions(page);
    await page.goto('./#/dashboard');
    const go = page.getByTestId('continue-item').getByTestId('continue-resume');
    await expect(go).toBeVisible();
    await slow(page);
    await page.evaluate(tapAtOnce, cell(2));
    await go.click();
    await tapped(page);
    await page.locator(cell(5)).click();
    const marked = async () => {
      const all = await stored<{ id: string; items: { progress?: string }[] }>(page, 'sessions');
      return all.map((s) => [s.id, s.items[0].progress?.split(',').flatMap((v, i) => (v === '0' ? [] : [i]))]);
    };
    await expect.poll(marked).toEqual([[before.id, [0, 2, 5]]]);
  });
});

test('mine detection: a tap on a number changes nothing, and the puzzle can still be solved', async ({ page }) => {
  const p = make('mines', 1, 'e2e') as MinesPuzzle;
  await open(page, '#/logic?k=mines&l=1&s=e2e');
  await expect(id(page)).toHaveText(p.id);
  const cell = (i: number) => page.locator(`[role=gridcell][data-cell="${i}"]`);
  // a mark on a number could not be seen or taken away, and no solution holds one
  const numbers = p.clues.flatMap((n, i) => (n < 0 ? [] : [i]));
  for (const i of numbers) await cell(i).click();
  await page.waitForTimeout(300);
  expect(await sessions(page)).toEqual([]);
  const tools = page.getByTestId('logic-play').locator('button[aria-pressed]');
  for (const [i, mine] of p.solution.entries()) {
    if (p.clues[i] >= 0) continue;
    await tools.nth(mine ? 0 : 1).click();
    await cell(i).click();
  }
  await expect(page.getByTestId('logic-status')).toContainText('Solved');
  const [s] = await finished(page);
  expect(s.items[0]).toMatchObject({ completed: true, hints: 0 });
});

// ------------------------------------------------------------------------------------------------ chess (F02)

test.describe('chess', () => {
  const square = (page: Page, s: string) => page.getByTestId('chess-board').locator(`[data-square="${s}"]`);
  const drag = async (page: Page, m: string) => {
    await square(page, m.slice(0, 2)).click();
    await square(page, m.slice(2, 4)).click();
    if (m.length === 5) await page.getByTestId('chess-promotion').locator('button').first().click();
  };

  test('a typed move that fits two pieces is asked about; no sign tells which one is right', async ({ page }) => {
    const p = make('chess', 1, 'q446') as ChessPuzzle; // two rooks can go to g1, one of them mates
    await open(page, '#/logic?k=chess&l=1&s=q446');
    await expect(id(page)).toHaveText(p.id);
    const note = page.getByTestId('chess-note');
    const type = async (move: string) => {
      await page.getByTestId('chess-move').fill(move);
      await page.getByTestId('chess-move').press('Enter');
    };
    await type('Rg1');
    await expect(note).toContainText('can mean different moves');
    await expect(note).toContainText('Rbg1');
    await expect(note).not.toContainText('#');
    await type('Rg9');
    await expect(note).toContainText('not a legal move');
    await type('Rbg1');
    await expect.poll(async () => (await sessions(page))[0]?.items[0].completed).toBe(true);
    expect((await sessions(page))[0].items[0]).toMatchObject({ correct: 1, total: 1, hints: 0 });
  });

  /** a legal move that does not reach the goal */
  const wrongMove = (p: ChessPuzzle) =>
    legalMoves(parseFen(p.fen))
      .map(uci)
      .find((m) => m.length === 4 && !checkChessMove(p.fen, m, p.goal, p.goal === 'win' ? 1 : p.moves).right)!;

  test('every level is solved move by move; the explanation follows', async ({ page }) => {
    await open(page, '#/logic?k=chess&l=1&s=e2e');
    for (const level of [1, 2, 3, 4, 5] as const) {
      const p = make('chess', level, 'e2e') as ChessPuzzle;
      if (level > 1) await page.goto(`./#/logic?k=chess&l=${level}&s=e2e`);
      await expect(id(page)).toHaveText(p.id);
      const own = p.goal === 'win' ? 1 : p.moves;
      for (let k = 0; k < own; k++) {
        await drag(page, p.line[2 * k]);
        // the board takes no move while the last one is judged
        await expect(page.getByTestId('chess-judging')).toHaveCount(0);
        if (k + 1 < own) await expect(page.getByTestId('chess-note')).toBeVisible();
      }
      await expect(page.getByTestId('chess-why'), `level ${level}`).toBeVisible();
      await expect(page.getByTestId('logic-hint')).toBeDisabled();
    }
    const done = await finished(page, 5);
    for (const s of done) expect(s.items[0]).toMatchObject({ completed: true, hints: 0, revealed: false });
    for (const s of done) expect(s.items[0].correct).toBe(s.items[0].total);
  });

  test('a wrong move is taken back and counted; typed notation and the keyboard work', async ({ page }) => {
    const p = make('chess', 1, 'e2e') as ChessPuzzle;
    await open(page, '#/logic?k=chess&l=1&s=e2e');
    await expect(id(page)).toHaveText(p.id);
    await page.getByTestId('chess-move').fill('Zz9');
    await page.getByTestId('chess-go').click();
    await expect(page.getByTestId('chess-note')).toBeVisible();
    await drag(page, wrongMove(p));
    await expect(page.getByTestId('logic-status')).toContainText('wrong tries: 1');
    await expect(page.getByTestId('chess-why')).toHaveCount(0);
    await page.getByTestId('chess-move').fill(p.line[0]);
    await page.getByTestId('chess-move').press('Enter');
    await expect(page.getByTestId('chess-why')).toBeVisible();
    const [s] = await finished(page);
    expect(s.items[0]).toMatchObject({ completed: true });
    expect(s.items[0].correct).toBe(s.items[0].total - 1); // found, but not at the first try
  });

  test('restart: a task that goes on keeps its wrong tries; after the end a second attempt begins', async ({
    page,
  }) => {
    const p = make('chess', 1, 'e2e') as ChessPuzzle;
    await open(page, '#/logic?k=chess&l=1&s=e2e');
    await expect(id(page)).toHaveText(p.id);
    const status = page.getByTestId('logic-status');
    const solve = async () => {
      await page.getByTestId('chess-move').fill(p.line[0]);
      await page.getByTestId('chess-move').press('Enter');
      await expect(page.getByTestId('chess-why')).toBeVisible();
    };
    await drag(page, wrongMove(p));
    await expect(status).toContainText('wrong tries: 1');
    await page.getByTestId('logic-restart').click();
    await page.getByTestId('logic-restart-confirm').click();
    await expect(status).toContainText('wrong tries: 1');
    await solve();
    await page.getByTestId('logic-restart').click();
    await expect(status).toContainText('wrong tries: 0');
    await solve();
    const all = await finished(page, 2);
    const total = all[0].items[0].total;
    expect(all.map((s) => [s.items[0].correct, s.items[0].again]).sort()).toEqual([
      [total - 1, undefined],
      [total, true],
    ]);
  });
});

// ------------------------------------------------------------------------------------------------ words (F03, F04)

test.describe('cryptogram and anagram', () => {
  for (const lang of ['en', 'ar'] as const)
    test(`cryptogram, ${lang}: typed from the keyboard, continued after a reload, solved`, async ({ page }) => {
      const p = make('cryptogram', 2, 'e2e', lang) as CryptogramPuzzle;
      await open(page, `#/logic?k=cryptogram&l=2&s=e2e&g=${lang}`, lang);
      await expect(id(page)).toHaveText(p.id);
      const open_ = p.givens.flatMap((g, k) => (g ? [] : [k]));
      const letter = (k: number) => [...ALPHABET[lang]][p.solution[k] - 1];
      const cell = (k: number) => page.getByTestId('cryptogram-text').locator(`[data-letter="${k}"]`).first();
      const half = Math.floor(open_.length / 2);
      for (const k of open_.slice(0, half)) {
        await cell(k).click();
        await pressLetter(cell(k), letter(k));
      }
      await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
      await page.reload();
      await page.getByTestId('resume-offer').getByRole('button').first().click();
      await expect(cell(open_[0])).toContainText(letter(open_[0]));
      for (const k of open_.slice(half)) {
        await cell(k).click();
        await pressLetter(cell(k), letter(k));
      }
      await expect(page.getByTestId('cryptogram-solution')).toHaveText(p.text);
      const [s] = await finished(page);
      expect(s.items[0]).toMatchObject({ completed: true, hints: 0, correct: open_.length, total: open_.length });
    });

  test('anagram: another listed word is right, a listed non-anagram is not', async ({ page }) => {
    // the first seed with a word that has two answers
    let seed = 0;
    let p: AnagramPuzzle;
    do p = make('anagram', 3, `alt${seed}`, 'en') as AnagramPuzzle;
    while (!p.words.some((w) => w.accepted.length > 1) && ++seed < 400);
    const i = p.words.findIndex((w) => w.accepted.length > 1);
    expect(i).toBeGreaterThanOrEqual(0);
    await open(page, `#/logic?k=anagram&l=3&s=alt${seed}&g=en`);
    await expect(id(page)).toHaveText(p.id);
    const other = p.words[i].accepted.find((a) => a.toLowerCase() !== p.words[i].word.toLowerCase())!;
    await page.locator(`#anagram-${i}`).fill([...other].reverse().join(''));
    await page.getByTestId(`anagram-check-${i}`).click();
    await expect(page.getByTestId(`anagram-note-${i}`)).not.toBeEmpty();
    await expect(page.locator(`#anagram-${i}`)).toBeEnabled();
    await page.locator(`#anagram-${i}`).fill(other);
    await page.locator(`#anagram-${i}`).press('Enter');
    await expect(page.locator(`#anagram-${i}`)).toBeDisabled();
    await expect(page.getByTestId(`anagram-note-${i}`)).toContainText(other);
  });

  test('anagram, Arabic: the form of the hamza does not matter', async ({ page }) => {
    let seed = 0;
    let p: AnagramPuzzle;
    do p = make('anagram', 2, `hamza${seed}`, 'ar') as AnagramPuzzle;
    while (!p.words.some((w) => /[أإآ]/.test(w.word)) && ++seed < 400);
    await open(page, `#/logic?k=anagram&l=2&s=hamza${seed}&g=ar`, 'ar');
    await expect(id(page)).toHaveText(p.id);
    for (const [i, w] of p.words.entries()) {
      await page.locator(`#anagram-${i}`).fill(w.word.replace(/[أإآ]/g, 'ا'));
      await page.locator(`#anagram-${i}`).press('Enter');
      await expect(page.locator(`#anagram-${i}`)).toBeDisabled();
    }
    await expect(page.getByTestId('logic-hint')).toBeDisabled();
    expect((await finished(page))[0].items[0]).toMatchObject({ completed: true, hints: 0 });
  });
});

// ------------------------------------------------------------------------------------------------ numbers (F05, F06)

test.describe('arithmetic crossword and mental arithmetic', () => {
  test('arithmetic crossword: a wrong number is marked, the right ones solve it', async ({ page }) => {
    const p = make('arithcross', 2, 'e2e') as ArithCrossPuzzle;
    await open(page, '#/logic?k=arithcross&l=2&s=e2e');
    await expect(id(page)).toHaveText(p.id);
    const cells = p.solution.flatMap((v, i) => (v && !p.givens[i] ? [i] : []));
    const cell = (i: number) => page.getByTestId('arithcross-grid').locator(`[data-cell="${i}"]`);
    const pad = (v: number) =>
      page
        .getByTestId('logic-pad')
        .getByRole('button', { name: new RegExp(`^${v}(\\D|$)`) })
        .first();
    const wrong = p.bank.find((b) => b !== p.solution[cells[0]])!;
    await cell(cells[0]).click();
    await pad(wrong).click();
    await page.getByTestId('logic-check').click();
    await expect(cell(cells[0])).toHaveAttribute('aria-invalid', 'true');
    for (const i of cells) {
      await cell(i).click();
      if ((await cell(i).textContent()) === String(p.solution[i])) continue;
      await page.keyboard.press('Backspace');
      await pad(p.solution[i]).click();
    }
    await expect(page.getByTestId('logic-hint')).toBeDisabled();
    const [s] = await finished(page);
    expect(s.items[0]).toMatchObject({ completed: true, hints: 1, correct: cells.length });
  });

  test('arithmetic crossword: a hint names the equation, then the reason, then the number; keys of both number systems', async ({
    page,
  }) => {
    const p = make('arithcross', 1, 'e2e') as ArithCrossPuzzle;
    await open(page, '#/logic?k=arithcross&l=1&s=e2e');
    await expect(id(page)).toHaveText(p.id);
    const cell = (i: number) => page.getByTestId('arithcross-grid').locator(`[data-cell="${i}"]`);
    const first = p.solution.findIndex((v, i) => v > 0 && !p.givens[i]);
    const h = arithHint(p, p.givens, first)!;
    expect(h.why).not.toBe('none');
    const hint = page.getByTestId('logic-hint');
    const text = page.getByTestId('logic-hint-text');
    await hint.click();
    await expect(text).toContainText('Look at the marked equation');
    await expect(cell(h.cell)).toHaveText('');
    await hint.click();
    await expect(text).toContainText('?');
    await expect(text).not.toContainText(`The number is ${h.value}`);
    await expect(cell(h.cell)).toHaveText('');
    await hint.click();
    await expect(text).toContainText(`The number is ${h.value}`);
    await expect(cell(h.cell)).toHaveText(String(h.value));

    // digits typed with an Arabic keyboard; a wrong number is pointed out first, without a reason step
    const wrong = p.bank.find((b) => b !== h.value && b < 10 && b !== p.solution[h.cell])!;
    await cell(h.cell).click();
    await page.keyboard.press('Backspace');
    await pressLetter(cell(h.cell), '٠١٢٣٤٥٦٧٨٩'[wrong]);
    await expect(cell(h.cell)).toHaveText(String(wrong));
    await hint.click();
    await expect(text).toContainText('not right');
    await hint.click();
    await expect(cell(h.cell)).toHaveText(String(h.value));
    await expect.poll(async () => (await sessions(page))[0].items[0].hints).toBe(5);
  });

  test('mental arithmetic: accuracy and active time are separate figures, answers are exact', async ({ page }) => {
    const p = make('mental', 1, 'e2e') as MentalPuzzle;
    await open(page, '#/logic?k=mental&l=1&s=e2e');
    await expect(id(page)).toHaveText(p.id);
    await page.getByTestId('mental-start').click();
    for (const [i, v] of p.solution.entries()) {
      await expect(page.getByTestId('mental-answer')).toHaveValue('');
      await page.getByTestId('mental-answer').fill(String(i === 3 ? v + 1 : v));
      await page.getByTestId('mental-answer').press('Enter');
    }
    const n = p.solution.length;
    await expect(page.getByTestId('mental-accuracy')).toHaveText(`${Math.round(((n - 1) / n) * 100)}%`);
    await expect(page.getByTestId('mental-time')).toHaveText(/^\d+:\d\d$/);
    await expect(page.getByTestId('mental-mistakes').locator('li')).toHaveCount(1);
    const [s] = await finished(page);
    expect(s.items[0]).toMatchObject({ completed: true, correct: n - 1, total: n });
    expect(s.items[0].activeMs).toBeGreaterThan(0);

    // a second round is stopped after two answers: its accuracy is that of the answers given
    await page.getByTestId('logic-restart').click();
    await page.getByTestId('mental-start').click();
    for (const v of p.solution.slice(0, 2)) {
      await page.getByTestId('mental-answer').fill(String(v));
      await page.getByTestId('mental-answer').press('Enter');
    }
    await page.getByTestId('mental-stop').click();
    await expect(page.getByTestId('mental-accuracy')).toHaveText('100%');
    await page.goto('./#/history');
    const share = `${Math.round(((n - 1) / n) * 1000) / 10}%`;
    await expect(page.getByTestId('row-mental')).toHaveText([
      'Correct / answered: 2/2 · 100%',
      `Correct / answered: ${n - 1}/${n} · ${share}`,
    ]);
    await page.goto('./#/performance');
    const all = `${Math.round(((n + 1) / (n + 2)) * 1000) / 10}%`;
    await expect(page.getByTestId('perf-mental')).toContainText(`${n + 1} / ${n + 2}`);
    await expect(page.getByTestId('perf-mental')).toContainText(`Accuracy: ${all}`);
    await expect(page.getByTestId('perf-mental')).toContainText(/Active time per answer: \d+\.\d s/);
  });

  test('a note opens the very puzzle it names: language of the words, options of the round', async ({ page }) => {
    const words = make('cryptogram', 2, 'e2e', 'ar') as CryptogramPuzzle;
    await open(page, '#/logic?k=cryptogram&l=2&s=e2e&g=ar', 'en');
    await expect(id(page)).toHaveText(words.id);
    await page.getByTestId('logic-save').click();
    await page.goto('./#/logic?k=mental&l=2&s=ops&o=m-10-0');
    await expect(id(page)).toHaveText(/^MEN-L2-/);
    const round = (await id(page).textContent())!;
    await page.getByTestId('logic-save').click();
    await page.goto('./#/workspace');
    for (const [title, name] of [
      ['Words', 'Cryptograms · Level 2 · العربية'],
      ['Round', 'Mental arithmetic · Level 2'],
    ]) {
      await page.getByTestId('ws-new-note').click();
      await page.getByTestId('note-title').fill(title);
      await page.getByTestId('note-body').fill('Try again');
      await page.getByTestId('note-link-add').click();
      await page.getByTestId('note-link-picker').getByRole('option', { name }).getByRole('button').click();
      await page.getByTestId('note-save-ws').click();
      await expect(page.getByTestId('note').filter({ hasText: title })).toHaveCount(1);
    }
    for (const [title, puzzle] of [
      ['Words', words.id],
      ['Round', round],
    ]) {
      await page.goto('./#/workspace');
      await page.getByTestId('note').filter({ hasText: title }).getByTestId('note-link').click();
      await expect(id(page)).toHaveText(puzzle);
    }
  });

  test('mental arithmetic: the chosen operations hold, and the address keeps them', async ({ page }) => {
    await open(page, '#/logic?k=mental&l=2&s=ops&o=m-20-0');
    await expect(id(page)).toHaveText(/^MEN-L2-/);
    const first = await id(page).textContent();
    await expect(page.getByTestId('mental-op-*')).toBeChecked();
    await expect(page.getByTestId('mental-op-+')).not.toBeChecked();
    await expect(page.getByTestId('mental-count')).toHaveValue('20');
    await page.getByTestId('mental-start').click();
    await expect(page.getByTestId('mental-question')).toHaveText(/^\d+ × \d+$/);
    await page.goto('./#/logic?k=mental&l=2&s=ops&o=m-10-0');
    await expect(id(page)).not.toHaveText(first!);
  });
});

// ------------------------------------------------------------------------------------------------ hints (F09, F10)

test.describe('hints in stages', () => {
  test('where, why, then the value; each stage is counted', async ({ page }) => {
    await open(page, '#/logic?k=futoshiki&l=2&s=e2e');
    await expect(id(page)).toHaveText(/^FUT-L2-/);
    const values = () =>
      page
        .getByTestId('logic-play')
        .locator('[data-cell]')
        .evaluateAll((x) => x.filter((e) => /^\d/.test(e.textContent ?? '')).length);
    const texts: string[] = [];
    const before = await values();
    for (let k = 1; k <= 3; k++) {
      await page.getByTestId('logic-hint').click();
      await expect.poll(async () => (await sessions(page))[0]?.items[0].hints).toBe(k);
      texts.push((await page.getByTestId('logic-hint-text').textContent()) ?? '');
    }
    expect(new Set(texts).size).toBe(3);
    expect(await values()).toBe(before + 1);
  });

  test('every type that is solved by steps can be finished by hints alone', async ({ page }) => {
    test.setTimeout(240_000);
    await open(page, '#/dashboard');
    for (const kind of [
      'magic',
      'futoshiki',
      'nonogram',
      'cryptarithm',
      'arithcross',
      'cryptogram',
      'logicgrid',
      'mines',
    ]) {
      await page.goto(`./#/logic?k=${kind}&l=1&s=hints&g=en`);
      await expect(page.getByTestId('logic-play')).toHaveAttribute('data-kind', kind);
      const hint = page.getByTestId('logic-hint');
      await expect(hint).toBeEnabled();
      for (let k = 0; k < 400 && (await hint.isEnabled()); k++) await hint.click();
      await expect(hint, kind).toBeDisabled();
      const item = async () => (await sessions(page)).find((x) => x.activity === kind)?.items[0];
      await expect.poll(async () => (await item())?.completed, { message: kind }).toBe(true);
      expect(await item(), kind).toMatchObject({ revealed: false });
      expect((await item())!.hints).toBeGreaterThan(2);
    }
  });
});

// ------------------------------------------------------------------------------------------------ daily pack (F07)

test.describe('daily pack', () => {
  const places = (page: Page) =>
    page
      .getByTestId('pack-item')
      .evaluateAll((x) => x.map((e) => [(e as HTMLElement).dataset.kind, (e as HTMLElement).dataset.state]));

  test('the same date gives the same pack; a finished puzzle counts once', async ({ page, browser }) => {
    test.setTimeout(240_000);
    await open(page, '#/pack');
    await expect(page.getByTestId('pack-item')).toHaveCount(5);
    const plan = await places(page);
    const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const second = await other.newPage();
    await open(second, '#/pack');
    await expect(second.getByTestId('pack-item')).toHaveCount(5);
    expect(await places(second)).toEqual(plan);
    await other.close();

    await page.getByTestId('pack-size').selectOption('3');
    await expect(page.getByTestId('pack-item')).toHaveCount(3);
    const requests: string[] = [];
    page.on('request', (r) => requests.push(`${r.method()} ${new URL(r.url()).origin}`));
    for (let n = 1; n <= 3; n++) {
      await page.getByTestId(`pack-open-${n}`).click();
      const area = page.getByTestId('pack-play');
      await expect(area).toBeVisible();
      if ((await places(page))[n - 1][0] === 'mental') {
        // a round without an answer is no result
        await area.getByTestId('mental-start').click();
        await area.getByTestId('mental-answer').fill('1');
        await area.getByTestId('mental-answer').press('Enter');
        await area.getByTestId('mental-stop').click();
      } else await reveal(area);
      await expect.poll(async () => (await places(page))[n - 1][1]).toBe('done');
      // the choices of the day are fixed by the first puzzle
      await expect(page.getByTestId('pack-size')).toBeDisabled();
    }
    await expect(page.getByTestId('pack-complete')).toBeVisible();
    await expect(page.getByTestId('pack-advice')).toHaveAttribute('data-reason', 'unsolved');
    const mine = await sessions(page);
    expect(mine).toHaveLength(3);
    expect(mine.every((s) => s.origin?.pack === '1/3/medium/en')).toBe(true);
    expect(new Set(requests)).toEqual(new Set([`GET ${new URL(page.url()).origin}`]));
    await page.goto('./#/dashboard');
    await expect(page.getByTestId('home-pack')).toBeVisible();
  });

  /** Opens a day on which the pack begins with a Sudoku, enters a digit, and returns the day. */
  const startSudoku = async (page: Page) => {
    const days = page.getByTestId('pack-week').locator('button');
    await expect(days).toHaveCount(7);
    for (let k = (await days.count()) - 1; k >= 0; k--) {
      await days.nth(k).click();
      if ((await places(page))[0][0] === 'sudoku') break;
    }
    expect((await places(page))[0][0]).toBe('sudoku');
    await page.getByTestId('pack-open-1').click();
    await page.getByTestId('pack-play').locator('input:not([readonly])').first().fill('1');
    await expect.poll(async () => (await stored(page, 'play')).length).toBe(1);
    return page.locator('[data-testid="pack-week"] button[aria-pressed="true"]').getAttribute('data-date');
  };

  test('a round of mental arithmetic that was started again gives the pack its result, not the one before', async ({
    page,
  }) => {
    await open(page, '#/pack');
    const days = page.getByTestId('pack-week').locator('button');
    await expect(days).toHaveCount(7);
    let at = -1;
    for (let k = (await days.count()) - 1; k >= 0 && at < 0; k--) {
      await days.nth(k).click();
      at = (await places(page)).findIndex((x) => x[0] === 'mental');
    }
    expect(at).toBeGreaterThanOrEqual(0); // every type comes up within five days
    const day = await page.locator('[data-testid="pack-week"] button[aria-pressed="true"]').getAttribute('data-date');
    const answer = async (n: number) => {
      for (let k = 0; k < n; k++) {
        await page.getByTestId('mental-answer').fill('1');
        await page.getByTestId('mental-answer').press('Enter');
        await expect(page.getByTestId('mental-answer')).toHaveValue('');
      }
    };
    const recorded = async () => (await sessions(page)).sort((a, b) => a.id.localeCompare(b.id));
    const state = async () => (await places(page))[at][1];
    const back = async () => {
      await page.goto('./#/pack');
      await page.locator(`[data-testid="pack-week"] button[data-date="${day}"]`).click();
    };

    await page.getByTestId(`pack-open-${at + 1}`).click();
    await page.getByTestId('mental-start').click();
    await answer(3);
    await page.goto('./#/workspace');
    await page.getByTestId('unfinished-restart').click();
    await page.getByTestId('unfinished-restart-confirm').click();
    await page.getByTestId('mental-start').click();
    await answer(1);
    await back();
    await expect.poll(state).toBe('paused'); // the first attempt was ended without a result
    await page.getByTestId(`pack-open-${at + 1}`).click();
    // started again on the page itself: the same rule
    await answer(1);
    await page.getByTestId('logic-restart').click();
    await page.getByTestId('logic-restart-confirm').click();
    await expect.poll(state).toBe('open');
    await page.getByTestId('mental-start').click();
    await answer(4);
    await expect.poll(state).toBe('paused');
    await page.getByTestId('mental-stop').click();
    await expect.poll(state).toBe('done');
    const all = await recorded();
    expect(all.map((s) => s.status)).toEqual(['completed', 'completed', 'completed']);
    expect(all.every((s) => s.origin?.pack === all[0].origin!.pack)).toBe(true);
    // the answers of the first attempt were shown, so the later ones are second attempts
    expect(all.map((s) => [!!s.items[0].again, s.items[0].stopped ?? null])).toEqual([
      [false, null],
      [true, null],
      [true, 'player'],
    ]);
    // played once more after the result: ordinary practice
    await page.getByTestId('logic-restart').click();
    await page.getByTestId('mental-start').click();
    await answer(1);
    await page.getByTestId('mental-stop').click();
    await expect.poll(async () => (await recorded()).map((s) => !!s.origin)).toEqual([true, true, true, false]);
  });

  test('a round of mental arithmetic without a mistake is solved without help, one with a mistake is not', async ({
    page,
  }) => {
    await open(page, '#/pack');
    const days = page.getByTestId('pack-week').locator('button');
    await expect(days).toHaveCount(7);
    let done = 0;
    for (let k = (await days.count()) - 1; k >= 0 && done < 2; k--) {
      await days.nth(k).click();
      const at = (await places(page)).findIndex((x) => x[0] === 'mental');
      if (at < 0) continue;
      const date = (await days.nth(k).getAttribute('data-date'))!;
      // the puzzle of this place, as src/learning/pack.ts makes it (medium): that module needs a browser
      const slot = { level: ([2, 3, 3, 2, 3] as const)[at], seed: `pack1-${date.replaceAll('-', '')}-${at + 1}` };
      const p = make('mental', slot.level, slot.seed) as MentalPuzzle;
      await page.getByTestId(`pack-open-${at + 1}`).click();
      await page.getByTestId('mental-start').click();
      for (const [i, v] of p.solution.entries()) {
        await expect(page.getByTestId('mental-answer')).toHaveValue('');
        await page.getByTestId('mental-answer').fill(String(done && !i ? v + 1 : v));
        await page.getByTestId('mental-answer').press('Enter');
      }
      await expect.poll(async () => (await places(page))[at][1]).toBe('done');
      await expect(page.getByText(/Solved without help: \d/)).toContainText(`Solved without help: ${done ? 0 : 1}`);
      done++;
    }
    expect(done).toBe(2);
  });

  test('a started puzzle waits and is continued as the same result', async ({ page }) => {
    await open(page, '#/pack');
    const date = await startSudoku(page);
    await page.goto('./#/dashboard');
    await page.goto('./#/pack');
    await page.locator(`[data-testid="pack-week"] button[data-date="${date}"]`).click();
    await expect.poll(async () => (await places(page))[0][1]).toBe('paused');
    await page.getByTestId('pack-open-1').click();
    await expect(page.getByTestId('pack-play').locator('input:not([readonly])').first()).toHaveValue('1');
    await reveal(page.getByTestId('pack-play'));
    await expect.poll(async () => (await places(page))[0][1]).toBe('done');
    expect(await sessions(page)).toHaveLength(1);
  });

  test('a damaged puzzle of the pack is discarded only after a question; its place is open again', async ({ page }) => {
    await open(page, '#/pack');
    const date = await startSudoku(page);
    await page.goto('./#/dashboard');
    await page.evaluate(
      () =>
        new Promise<void>((ok) => {
          const r = indexedDB.open('algevia-results');
          r.onsuccess = () => {
            const store = r.result.transaction('play', 'readwrite').objectStore('play');
            store.getAll().onsuccess = (e) => {
              const [play] = (e.target as IDBRequest<{ state: unknown }[]>).result;
              store.put({ ...play, state: { vals: 'x' } }).onsuccess = () => {
                r.result.close();
                ok();
              };
            };
          };
        }),
    );
    await page.goto('./#/pack');
    await page.reload();
    await page.locator(`[data-testid="pack-week"] button[data-date="${date}"]`).click();
    await page.getByTestId('pack-open-1').click();
    await expect(page.getByTestId('pack-problem')).toContainText('damaged or incomplete');
    await page.getByTestId('pack-discard').click();
    await expect(page.getByTestId('pack-problem')).toContainText('Discard this unfinished puzzle?');
    expect((await sessions(page)).map((s) => s.status)).toEqual(['active']);
    await page.getByTestId('pack-discard-confirm').click();
    await expect.poll(async () => (await places(page))[0][1]).toBe('open');
    expect((await sessions(page)).map((s) => s.status)).toEqual(['abandoned']);
  });

  test('a puzzle begun on another device cannot be continued here: the page says so and offers a new start', async ({
    page,
  }) => {
    await open(page, '#/pack');
    const date = await startSudoku(page);
    // what a synchronised result looks like on the second device: the session without its board
    await page.goto('./#/dashboard');
    await page.evaluate(
      () =>
        new Promise<void>((ok) => {
          const r = indexedDB.open('algevia-results');
          r.onsuccess = () => {
            const tx = r.result.transaction('play', 'readwrite');
            tx.objectStore('play').clear();
            tx.oncomplete = () => {
              r.result.close();
              ok();
            };
          };
        }),
    );
    await page.goto('./#/pack');
    await page.reload();
    await page.locator(`[data-testid="pack-week"] button[data-date="${date}"]`).click();
    await expect.poll(async () => (await places(page))[0][1]).toBe('away');
    await expect(page.getByTestId('pack-open-1')).toHaveText('Start here');
    await page.getByTestId('pack-open-1').click();
    await expect(page.getByTestId('pack-play').locator('input:not([readonly])').first()).toHaveValue('');
    await reveal(page.getByTestId('pack-play'));
    await expect.poll(async () => (await places(page))[0][1]).toBe('done');
    const all = await sessions(page);
    expect(all.map((s) => s.status).sort()).toEqual(['active', 'completed']);
    expect(all.every((s) => !!s.origin?.pack)).toBe(true);
  });
});

// ------------------------------------------------------------------- what a puzzle tells while it goes on (D-90)

test.describe('a puzzle that goes on', () => {
  const S4 = generateSudokuBatch(4, 2, 1, 'aa').puzzles[0];
  const empty = S4.puzzle.flatMap((v, i) => (v ? [] : [i]));
  const wrong = (i: number) => String((S4.solution[i] % 4) + 1);
  const openSudoku = async (page: Page, play = true) => {
    await open(page, '#/sudoku');
    await page.locator('select').first().selectOption('4');
    await page.locator('input[type=number]').fill('1');
    await page.locator('input.code').fill('aa');
    await page.getByRole('button', { name: 'Generate' }).click();
    await expect(page.getByTestId('sudoku-grid')).toHaveCount(1);
    if (play) await page.getByTestId('sudoku-solve').click();
  };
  const digit = (page: Page, i: number) => page.getByTestId('sudoku-play').locator(`[data-cell="${i}"]`);

  test('Sudoku: says how much is filled in, never how much is right', async ({ page }) => {
    await openSudoku(page);
    const status = page.getByTestId('sudoku-progress');
    await digit(page, empty[0]).fill(wrong(empty[0]));
    await expect(status).toContainText(`Cells filled: 1 of ${empty.length}`);
    await digit(page, empty[0]).fill(String(S4.solution[empty[0]]));
    await expect(status).toContainText(`Cells filled: 1 of ${empty.length}`);
    // a key that means nothing here leaves the digit as it is; a digit of the other script counts
    await digit(page, empty[0]).focus();
    for (const key of ['a', '7', '-', '٩']) await page.keyboard.insertText(key);
    await expect(digit(page, empty[0])).toHaveValue(String(S4.solution[empty[0]]));
    await page.keyboard.press('Backspace');
    await expect(digit(page, empty[0])).toHaveValue('');
    await page.keyboard.insertText('٠١٢٣٤'[S4.solution[empty[0]]]);
    await expect(digit(page, empty[0])).toHaveValue(String(S4.solution[empty[0]]));
    // on Home as well, while the result of an attempt that was ended counts the right ones
    await digit(page, empty[1]).fill(wrong(empty[1]));
    await page.goto('./#/dashboard');
    await expect(page.getByTestId('continue-item')).toContainText(`2 of ${empty.length}`);
    await page.getByTestId('continue-resume').click();
    for (const i of empty) await digit(page, i).fill(i === empty[1] ? wrong(i) : String(S4.solution[i]));
    await expect(status).toContainText('Everything is filled in, but not everything is right yet.');
    await digit(page, empty[1]).fill(String(S4.solution[empty[1]]));
    await expect(status).toContainText('Solved');
    const [s] = await finished(page);
    expect(s.items[0]).toMatchObject({ completed: true, hints: 0, correct: empty.length });
  });

  test('Sudoku: the arrow keys go from cell to cell, a new digit replaces the old one', async ({ page }) => {
    await openSudoku(page);
    const at = () => page.evaluate(() => Number((document.activeElement as HTMLElement).dataset.cell));
    await digit(page, 5).focus();
    for (const [key, cell] of [
      ['ArrowRight', 6],
      ['ArrowDown', 10],
      ['ArrowLeft', 9],
      ['ArrowUp', 5],
      ['ArrowLeft', 4],
      ['ArrowLeft', 4], // the end of the row
    ] as const) {
      await page.keyboard.press(key);
      expect(await at(), key).toBe(cell);
    }
    const c = digit(page, empty[0]);
    await c.focus();
    await page.keyboard.press('1');
    await page.keyboard.press('2');
    await expect(c).toHaveValue('2');
    await page.keyboard.press('Backspace');
    await expect(c).toHaveValue('');
  });

  test('"Show solution" and "Restart" ask first; a restarted board stays empty', async ({ page }) => {
    await openSudoku(page);
    const restart = page.getByTestId('sudoku-restart');
    await restart.click(); // nothing to lose: no question, and no attempt is recorded for it
    await expect(page.getByTestId('sudoku-restart-confirm')).toHaveCount(0);
    expect(await sessions(page)).toHaveLength(0);
    await digit(page, empty[0]).fill('1');
    await expect(page.getByTestId('save-state')).toContainText('Saved');

    await page.getByTestId('sudoku-reveal').dblclick(); // the second click does not answer the question
    await expect(page.getByTestId('sudoku-reveal-confirm')).toBeVisible();
    await expect(digit(page, empty[0])).toHaveValue('1');
    await page.keyboard.press('Escape');
    await page.getByTestId('sudoku-reveal').click();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sudoku-reveal')).toBeFocused();
    await expect(digit(page, empty[0])).toHaveValue('1');

    await restart.click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(digit(page, empty[0])).toHaveValue('1');
    await restart.click();
    await page.getByTestId('sudoku-restart-confirm').click();
    await expect(digit(page, empty[0])).toHaveValue('');
    await page.goto('./#/dashboard');
    await page.getByTestId('continue-resume').click();
    await expect(digit(page, empty[0])).toBeVisible();
    await expect(digit(page, empty[0])).toHaveValue('');
    expect(await sessions(page)).toHaveLength(1);
  });

  test('a logic board that was restarted stays empty as well', async ({ page }) => {
    const p = make('futoshiki', 1, 'aa') as FutoshikiPuzzle;
    const i = p.givens.findIndex((v) => !v);
    await open(page, '#/logic?k=futoshiki&l=1&s=aa');
    const cell = page.getByTestId('logic-play').locator(`[data-cell="${i}"]`);
    const value = p.solution[i] === 1 ? '2' : '1';
    await cell.click();
    await page.keyboard.press(value);
    await expect(page.getByTestId('logic-status')).toContainText('Filled in: 1 of');
    await page.getByTestId('logic-restart').click();
    await page.getByTestId('logic-restart-confirm').click();
    await expect(cell).toHaveText('');
    await page.goto('./#/dashboard');
    await page.getByTestId('continue-resume').click();
    await expect(cell).toBeVisible();
    await expect(cell).toHaveText('');
  });

  test('a solution that was on the page is known afterwards', async ({ page }) => {
    await openSudoku(page, false);
    await page.getByRole('button', { name: 'Show solution' }).click();
    await page.getByRole('button', { name: 'Hide solution' }).click();
    await page.getByTestId('sudoku-solve').click();
    // while it is solved, the solution is not one tap away without a question
    await expect(page.getByRole('button', { name: 'Show solution' })).toHaveCount(1);
    for (const i of empty) await digit(page, i).fill(String(S4.solution[i]));
    const [s] = await finished(page);
    expect(s.items[0]).toMatchObject({ completed: true, hints: 0, again: true });
    await page.goto('./#/history');
    await expect(page.getByTestId('row-status')).toHaveText('Solved, its solution was known');
  });

  const solve = async (page: Page, from = 0) => {
    for (const i of empty.slice(from)) await digit(page, i).fill(String(S4.solution[i]));
  };
  test('also when the puzzle was closed and opened again after its solution was shown', async ({ page }) => {
    await openSudoku(page);
    await digit(page, empty[0]).fill(String(S4.solution[empty[0]]));
    await reveal(page.locator('main'));
    await finished(page);
    await page.getByTestId('sudoku-solve').click(); // closed
    await page.getByTestId('sudoku-solve').click(); // and opened as a new attempt
    await solve(page);
    const all = (await finished(page, 2)).sort((a, b) => a.id.localeCompare(b.id));
    expect(all.map((s) => [s.items[0].revealed, !!s.items[0].again])).toEqual([
      [true, false],
      [false, true],
    ]);
  });

  test('also when a paused puzzle is continued after its solution was shown beside it', async ({ page }) => {
    await openSudoku(page);
    await digit(page, empty[0]).fill(String(S4.solution[empty[0]]));
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
    await page.getByTestId('sudoku-solve').click();
    await page.getByRole('button', { name: 'Show solution' }).click();
    await page.goto('./#/dashboard');
    await page.getByTestId('continue-resume').click();
    await solve(page, 1);
    const [s] = await finished(page);
    expect(s.items[0]).toMatchObject({ completed: true, hints: 0, revealed: false, again: true });
  });

  test('a question that was left open is gone with what it asked about', async ({ page }) => {
    await openSudoku(page);
    await solve(page, 1);
    const play = page.locator('main');
    const question = play.getByRole('group').getByRole('button', { name: 'Show solution' });
    await play.getByRole('button', { name: 'Show solution' }).click();
    await expect(question).toBeVisible();
    await digit(page, empty[0]).fill(String(S4.solution[empty[0]])); // solved: nothing is left to show
    await expect(page.getByTestId('sudoku-progress')).toContainText('Solved');
    await expect(question).toHaveCount(0);
    await play.getByRole('button', { name: 'Restart' }).click();
    await expect(play.getByRole('button', { name: 'Show solution' })).toBeEnabled();
    await expect(question).toHaveCount(0);
  });

  for (const lang of ['en', 'ar'] as const)
    test(`crossword, ${lang}: a word is typed letter by letter in its own direction`, async ({ page }) => {
      const dict = JSON.parse(readFileSync(`public/data/dictionaries/${lang}-3.json`, 'utf8')).entries as DictEntry[];
      const cw = generateCrossword(dict, lang, 1, 'aa')!;
      await open(page, '#/crosswords', lang);
      await page.locator('select').nth(1).selectOption('1');
      await page.locator('input.code').fill('aa');
      await page.getByRole('button', { name: lang === 'en' ? 'Generate' : 'توليد' }).click();
      await page.getByTestId('cw-solve').click();
      const cell = (r: number, c: number) => page.locator(`[data-rc="${r},${c}"]`);
      const down = cw.words.find((w) => w.dir === 'D')!;
      const across = cw.words.find((w) => w.dir === 'A')!;
      const status = page.getByTestId('cw-progress');
      const count = (n: number) =>
        lang === 'en' ? `Words filled in: ${n} of ${cw.words.length}` : `الكلمات المملوءة: ${n} من ${cw.words.length}`;
      const type = async (text: string) => {
        for (const ch of text) await page.keyboard.insertText(ch);
      };
      // across: a click and the letters
      await cell(across.r, across.c).click();
      await type(across.norm);
      for (const [k, ch] of [...across.norm].entries()) await expect(cell(across.r, across.c + k)).toHaveValue(ch);
      await expect(status).toContainText(count(1));
      // down: the arrow key chooses the direction, the letters follow
      await cell(down.r, down.c).focus();
      await page.keyboard.press('ArrowDown');
      await expect(cell(down.r + 1, down.c)).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await type(down.norm);
      for (const [k, ch] of [...down.norm].entries()) await expect(cell(down.r + k, down.c)).toHaveValue(ch);
      await expect(status).toContainText(count(2));
      // the key that goes on along a word points where the language reads
      await cell(across.r, across.c).focus();
      await page.keyboard.press(lang === 'en' ? 'ArrowRight' : 'ArrowLeft');
      await expect(cell(across.r, across.c + 1)).toBeFocused();
      // Backspace clears, and in an empty cell goes back
      await page.keyboard.press('Backspace');
      await expect(cell(across.r, across.c + 1)).toHaveValue('');
      await page.keyboard.press('Backspace');
      await expect(cell(across.r, across.c)).toBeFocused();
      // where two words cross, Space changes the direction
      const both = [...across.norm].findIndex((_, k) =>
        cw.words.some(
          (w) => w.dir === 'D' && w.c === across.c + k && across.r >= w.r && across.r < w.r + [...w.norm].length - 1,
        ),
      );
      await cell(across.r, across.c + both).focus();
      await page.keyboard.press(' ');
      await page.keyboard.insertText([...across.norm][both]);
      await expect(cell(across.r + 1, across.c + both)).toBeFocused();
      // a key that is no letter leaves the letter as it is
      await cell(across.r, across.c + both).focus();
      await page.keyboard.insertText('5');
      await expect(cell(across.r, across.c + both)).toHaveValue([...across.norm][both]);
      // a word that begins in a cell of its own is typed to its end, also where it runs through other words
      const covers = (w: (typeof cw.words)[number], r: number, c: number) =>
        w.dir === 'A'
          ? w.r === r && c >= w.c && c < w.c + [...w.norm].length
          : w.c === c && r >= w.r && r < w.r + [...w.norm].length;
      const own = cw.words.filter((w) => !cw.words.some((x) => x !== w && covers(x, w.r, w.c)));
      expect(own.some((w) => w.dir === 'D')).toBe(true);
      for (const w of own) {
        await cell(w.r, w.c).click();
        await type(w.norm);
        for (const [k, ch] of [...w.norm].entries())
          await expect(w.dir === 'D' ? cell(w.r + k, w.c) : cell(w.r, w.c + k)).toHaveValue(ch);
      }
    });

  test('on a phone the types of puzzles are one list, on a wide screen buttons', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page, '#/logic?k=kakuro&l=1&s=aa');
    await expect(id(page)).toHaveText(/^KAK-/);
    await expect(page.getByTestId('logic-tabs')).toBeHidden();
    await page.getByTestId('logic-type').selectOption('magic');
    await expect(id(page)).toHaveText(/^MAG-/);
    await noOverflow(page, 'logic page');
    await page.setViewportSize({ width: 1024, height: 780 });
    await expect(page.getByTestId('logic-type')).toBeHidden();
    await expect(page.getByTestId('logic-tabs')).toBeVisible();
  });

  test('an address without a seed makes a new puzzle each time, one without a level the easiest', async ({ page }) => {
    const seen = new Set<string>();
    for (const [hash, level] of [
      ['#/logic?k=futoshiki', '1'],
      ['#/logic?k=futoshiki&l=3', '3'],
      ['#/logic?k=futoshiki&l=3', '3'],
    ]) {
      await open(page, 'icon.svg');
      await page.goto(`./${hash}`);
      await expect(id(page)).toHaveText(new RegExp(`^FUT-L${level}-`));
      await expect(page.getByTestId('logic-level')).toHaveValue(level);
      seen.add(await id(page).innerText());
    }
    expect(seen.size).toBe(3);
  });

  for (const language of ['en', 'ar'] as const)
    test(`every level of every type says what its number means (${language})`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 });
      await open(page, '#/logic?k=kakuro&l=1&s=aa', language);
      await expect(id(page)).toHaveText(/^KAK-/);
      const types = await page
        .getByTestId('logic-type')
        .locator('option')
        .evaluateAll((l) => l.map((o) => (o as HTMLOptionElement).value));
      expect(types.length).toBeGreaterThan(17);
      const levels = page.getByTestId('logic-level').locator('option');
      for (const type of types) {
        await page.getByTestId('logic-type').selectOption(type);
        await expect(page.getByTestId('logic-type')).toHaveValue(type);
        const texts = await levels.allInnerTexts();
        expect(texts.length, type).toBeGreaterThan(2);
        for (const x of texts) expect(x, type).toMatch(/^\S.* · .*\S/);
        expect(texts.join(' '), type).not.toMatch(/undefined|NaN|\b(logic|chess)\.[a-z]/);
        expect(new Set(texts).size, type).toBe(texts.length); // two levels may share a size and differ in the givens
      }
    });
});

// ------------------------------------------------------------------------------------------------ editor (F08)

test.describe('puzzle editor', () => {
  const start = async (page: Page, kind: string) => {
    await page.getByTestId('editor-kind').selectOption(kind);
    await page.getByTestId('editor-new').click();
    await expect(page.getByTestId('editor-form')).toHaveAttribute('data-kind', kind);
  };
  const verdict = (page: Page) => page.getByTestId('editor-verdict').locator('[data-verdict]');
  const fill = async (board: Locator, values: number[]) => {
    await board.locator('[data-cell]').first().click();
    for (const [i, v] of values.entries()) {
      if (!v) continue;
      const c = board.locator('[data-cell]').nth(i);
      await c.click();
      await c.press(String(v));
    }
  };

  test('an ambiguous Sudoku is never saved as valid; the finished one is played, and its result stays apart', async ({
    page,
  }) => {
    const p = generateSudoku(4, 1, 'e2e-editor')!;
    const sent: string[] = [];
    page.on('request', (r) => r.method() !== 'GET' && sent.push(r.url()));
    await open(page, '#/editor');
    await expect(page.getByTestId('editor-matrix').locator('tbody tr')).toHaveCount(22);
    await start(page, 'sudoku');
    await page.getByTestId('editor-size').selectOption('4');
    const board = page.getByTestId('editor-board');
    const first = p.puzzle.findIndex((v) => v > 0);
    await fill(
      board,
      p.puzzle.map((v, i) => (i === first ? v : 0)),
    );
    await page.getByTestId('editor-check').click();
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'several');
    await expect(page.getByTestId('editor-solution')).toHaveCount(0);
    await page.getByTestId('editor-title').fill('Mine');
    await page.getByTestId('editor-save').click();
    await expect(page.getByTestId('editor-saved')).toHaveAttribute('data-state', 'draft');
    await expect(page.getByTestId('editor-play-saved')).toHaveCount(0);
    await page.getByTestId('editor-close').click();
    await expect(page.getByTestId('editor-item')).toHaveCount(1);
    await expect(page.getByTestId('editor-play')).toHaveCount(0);

    await page.getByTestId('editor-edit').click();
    await fill(board, p.puzzle);
    await page.getByTestId('editor-check').click();
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'unique');
    await page.getByTestId('editor-solution').click();
    await expect(page.getByTestId('editor-preview')).toBeVisible();
    await page.getByTestId('editor-save').click();
    await expect(page.getByTestId('editor-saved')).toHaveAttribute('data-state', 'ready');
    await page.getByTestId('editor-play-saved').click();

    const area = page.getByTestId('editor-playing');
    const open_ = p.puzzle.flatMap((v, i) => (v ? [] : [i]));
    const cell = (i: number) => area.locator('input').nth(i);
    // entries and hints stay while the page goes on saving (every save once made the board start again)
    for (const i of open_.slice(0, 2)) {
      await cell(i).fill(String(p.solution[i]));
      await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
      await page.waitForTimeout(600);
    }
    for (const n of [1, 2]) {
      await page.getByTestId('sudoku-hint').click();
      await expect.poll(async () => (await sessions(page))[0].items[0].hints).toBe(n);
      await page.waitForTimeout(600);
    }
    await expect(page.getByTestId('logic-hint-text')).toBeVisible();
    for (const i of open_.slice(0, 2)) await expect(cell(i)).toHaveValue(String(p.solution[i]));
    await page.reload();
    await expect(cell(open_[0])).toHaveValue(String(p.solution[open_[0]]));
    for (const i of open_.slice(1)) await cell(i).fill(String(p.solution[i]));
    await expect.poll(async () => (await sessions(page))[0].status).toBe('completed');
    // the solved board takes no more input, so it cannot become a second result
    await expect(cell(open_[0])).toHaveAttribute('readonly', '');
    await cell(open_[0]).press('1');
    await expect(cell(open_[0])).toHaveValue(String(p.solution[open_[0]]));
    expect(await sessions(page)).toHaveLength(1);
    const pdf = page.waitForEvent('download');
    await page.getByTestId('editor-print').click();
    expect((await pdf).suggestedFilename()).toMatch(/^algevia-sudoku-.*\.pdf$/);

    await page.goto('./#/history');
    await expect(page.getByTestId('row-custom')).toHaveCount(1);
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /CSV/ }).click()]);
    const lines = readFileSync(await csv.path(), 'utf8')
      .trim()
      .split(/\r?\n/);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/,"?own_puzzle"?$/);
    expect(lines[1]).toMatch(/,"?true"?$/);
    await page.goto('./#/performance');
    await expect(page.getByTestId('perf-puzzles')).toHaveCount(0);
    expect(sent).toEqual([]);
  });

  // The page reads its list again after every save. A board that was built anew from it lost its entries and hints.
  const futoshiki = make('futoshiki', 2, 'rest') as FutoshikiPuzzle;
  const nonogram = make('nonogram', 2, 'rest') as NonogramPuzzle;
  const clued = (list: string) => list.split(' ').map((word) => ({ word, clue: `about ${word}` }));
  const samples: CustomInput[] = [
    { kind: 'sudoku', size: 9, givens: generateSudoku(9, 2, 'rest')!.puzzle },
    { kind: 'futoshiki', n: futoshiki.n, givens: futoshiki.givens, rel: futoshiki.rel },
    { kind: 'nonogram', n: nonogram.n, cells: nonogram.solution },
    { kind: 'cryptarithm', op: '+', words: ['send', 'more', 'money'], known: '' },
    { kind: 'crossword', language: 'en', words: clued('algebra graph limit matrix') },
    { kind: 'wordsearch', language: 'en', size: 10, difficulty: 'easy', words: ['graph', 'limit', 'angle'] },
    { kind: 'cryptogram', language: 'en', level: 3, text: 'Every triangle has three sides and three angles.' },
    { kind: 'anagram', language: 'en', words: clued('graph limit angle') },
  ];
  for (const input of samples)
    test(`own ${input.kind}: the board stays as it is while its moves are saved`, async ({ page }) => {
      await open(page, '#/editor');
      await page.getByTestId('editor-new').click();
      await page.getByTestId('editor-save').click(); // the app makes its database with the first thing it stores
      await expect(page.getByTestId('editor-saved')).toBeVisible();
      await page.evaluate(
        (x) =>
          new Promise<void>((ok) => {
            const r = indexedDB.open('algevia-results');
            r.onsuccess = () => {
              const tx = r.result.transaction('items', 'readwrite');
              const data = { title: 'Mine', createdAt: 1, input: x, ready: true, level: 1 };
              tx.objectStore('items').put({ id: 'custom-puzzle:MINE', kind: 'custom-puzzle', updatedAt: 1, data });
              tx.oncomplete = () => {
                r.result.close();
                ok();
              };
            };
          }),
        input,
      );
      await page.goto('./#/editor?c=MINE');
      await page.reload();
      const area = page.getByTestId('editor-playing');
      await expect(area).toHaveAttribute('data-kind', input.kind);
      const hint = area.getByRole('button', { name: /^Hint/ });
      /** what the board and its hint show, without the clock and the state of the last save */
      const picture = () =>
        area.evaluate((e) => {
          const c = e.cloneNode(true) as HTMLElement;
          c.querySelectorAll('[data-testid="logic-time"], [data-testid="save-state"]').forEach((x) => x.remove());
          return [c.textContent, ...[...e.querySelectorAll('input')].map((i) => i.value)].join('|');
        });
      for (const n of [1, 2, 3]) {
        await hint.click();
        await expect.poll(async () => (await sessions(page))[0]?.items[0].hints).toBe(n);
        const before = await picture();
        await page.waitForTimeout(500);
        expect(await picture(), `hint ${n}`).toBe(before);
      }
      expect(await sessions(page)).toHaveLength(1);
    });

  test('a crossword of own words: played, and shown again from History with its clues', async ({ page }) => {
    const list = ['algebra', 'graph', 'limit', 'angle'];
    await open(page, '#/editor');
    await start(page, 'crossword');
    await page.getByTestId('editor-language').selectOption('en');
    for (const [i, w] of list.entries()) {
      if (!(await page.getByTestId(`editor-word-${i + 1}`).count())) await page.getByTestId('editor-add-word').click();
      await page.getByTestId(`editor-word-${i + 1}`).fill(w);
      await page.getByTestId(`editor-clue-${i + 1}`).fill(`about ${w}`);
    }
    await page.getByTestId('editor-check').click();
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'checked');
    await page.getByTestId('editor-save').click();
    await page.getByTestId('editor-play-saved').click();
    const area = page.getByTestId('editor-playing');
    for (const w of list) await expect(area).toContainText(`about ${w}`);
    // solved by hints alone; then the board takes no more input and keeps its one result
    const hint = page.getByTestId('crossword-hint');
    for (let k = 0; k < 200 && (await hint.isEnabled()); k++) await hint.click();
    await expect(hint).toBeDisabled();
    const first = page.getByTestId('crossword-play').locator('input').first();
    await expect(first).toHaveAttribute('readonly', '');
    const letter = await first.inputValue();
    await first.press('q');
    await expect(first).toHaveValue(letter);
    await expect
      .poll(async () => (await sessions(page)).map((s) => [s.status, s.items[0].completed]))
      .toEqual([['completed', true]]);
    await page.goto('./#/history');
    const row = page.getByTestId('history-row').first();
    await row.locator('button').first().click();
    await row.getByTestId('rebuild-puzzle').click();
    await row.getByRole('button', { name: /^Play again/ }).click();
    for (const w of list) await expect(row).toContainText(`about ${w}`);
  });

  test('what is typed while a check runs stays in the form; a cancelled draft is not stored', async ({ page }) => {
    // every message to a worker arrives late, as with a board that takes long to check
    await page.addInitScript(() => {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (this: Worker, ...a: unknown[]) {
        setTimeout(() => post.apply(this, a as Parameters<typeof post>), 1200);
      } as typeof post;
    });
    const p = generateSudoku(4, 1, 'e2e-editor')!;
    await open(page, '#/editor');
    const begin = async (title: string) => {
      await start(page, 'sudoku');
      await page.getByTestId('editor-size').selectOption('4');
      await fill(page.getByTestId('editor-board'), p.puzzle);
      await page.getByTestId('editor-title').fill(title);
      await page.getByTestId('editor-save').click();
    };
    await begin('First');
    await page.getByTestId('editor-title').fill('First, longer');
    const items = async () =>
      (await stored<{ kind: string; data: { title?: string } }>(page, 'items'))
        .filter((i) => i.kind === 'custom-puzzle')
        .map((i) => i.data.title);
    await expect.poll(items).toEqual(['First']);
    await expect(page.getByTestId('editor-title')).toHaveValue('First, longer');
    await expect(page.getByTestId('editor-saved')).toHaveCount(0); // the form shows more than what was saved
    await page.getByTestId('editor-save').click();
    await expect(page.getByTestId('editor-saved')).toHaveAttribute('data-state', 'ready');
    await page.getByTestId('editor-close').click();
    expect(await items()).toEqual(['First, longer']);

    await begin('Second');
    await page.getByTestId('editor-close').click();
    await expect(page.getByTestId('editor-item')).toHaveCount(1);
    await page.waitForTimeout(2500); // longer than the late answer
    expect(await items()).toEqual(['First, longer']);
  });

  test.describe('without a connection for the print fonts', () => {
    test.use({ serviceWorkers: 'block' }); // it would answer from its own requests, which the test cannot stop

    test('the print says why it fails; deleting the puzzle ends its paused game', async ({ page }) => {
      await page.route(/\.woff$/, (r) => r.abort());
      const p = generateSudoku(4, 1, 'e2e-editor')!;
      await open(page, '#/editor');
      await start(page, 'sudoku');
      await page.getByTestId('editor-size').selectOption('4');
      await fill(page.getByTestId('editor-board'), p.puzzle);
      await page.getByTestId('editor-save').click();
      await page.getByTestId('editor-play-saved').click();
      const area = page.getByTestId('editor-playing');
      const open_ = p.puzzle.findIndex((v) => !v);
      // a digit of the Arabic keyboard
      await area.locator('input').nth(open_).fill('٠١٢٣٤'[p.solution[open_]]);
      await expect(area.locator('input').nth(open_)).toHaveValue(String(p.solution[open_]));
      await expect.poll(async () => (await sessions(page)).map((s) => s.status)).toEqual(['active']);
      await page.getByTestId('editor-print').click();
      await expect(page.getByTestId('editor-print-failed')).toContainText('connection');
      await page.goto('./#/workspace');
      await expect(page.getByTestId('unfinished-item')).toHaveCount(1);
      await page.goto('./#/editor');
      await page.getByTestId('editor-delete').click();
      await page.getByTestId('editor-delete-confirm').click();
      await expect(page.getByTestId('editor-item')).toHaveCount(0);
      await expect.poll(async () => (await sessions(page)).map((s) => s.status)).toEqual(['abandoned']);
      await expect.poll(() => stored(page, 'play')).toEqual([]);
      await page.goto('./#/workspace');
      await expect(page.getByTestId('unfinished-item')).toHaveCount(0);
    });
  });

  test('a stored puzzle whose check cannot run is not called invalid; it opens again when the check runs', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const Real = window.Worker;
      window.Worker = class extends Real {
        constructor(...a: ConstructorParameters<typeof Worker>) {
          if (sessionStorage.getItem('no-worker')) throw new Error('no worker');
          super(...a);
        }
      };
    });
    const p = generateSudoku(4, 1, 'e2e-editor')!;
    await open(page, '#/editor');
    await start(page, 'sudoku');
    await page.getByTestId('editor-size').selectOption('4');
    await fill(page.getByTestId('editor-board'), p.puzzle);
    // the same button makes the check again; a check that did not run is no verdict
    await page.evaluate(() => sessionStorage.setItem('no-worker', '1'));
    await page.getByTestId('editor-check').click();
    await expect(page.getByTestId('editor-verdict')).toContainText('could not run');
    await page.evaluate(() => sessionStorage.removeItem('no-worker'));
    await page.getByTestId('editor-check').click();
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'unique');
    await page.getByTestId('editor-save').click();
    await expect(page.getByTestId('editor-saved')).toHaveAttribute('data-state', 'ready');
    await page.getByTestId('editor-play-saved').click();
    const area = page.getByTestId('editor-playing');
    await expect(area.locator('input')).toHaveCount(16);
    await page.evaluate(() => sessionStorage.setItem('no-worker', '1'));
    await page.reload();
    await expect(page.getByTestId('editor-refused')).toContainText('could not run');
    await expect(page.getByTestId('editor-print')).toBeDisabled();
    await page.evaluate(() => sessionStorage.removeItem('no-worker'));
    await page.getByTestId('editor-check-again').click();
    await expect(area.locator('input')).toHaveCount(16);
    await expect(page.getByTestId('editor-print')).toBeEnabled();
  });

  test('a puzzle that is still being made is not replaced without a question', async ({ page }) => {
    const p = generateSudoku(4, 1, 'e2e-editor')!;
    await open(page, '#/editor');
    await start(page, 'sudoku');
    await page.getByTestId('editor-size').selectOption('4');
    await fill(page.getByTestId('editor-board'), p.puzzle);
    await page.getByTestId('editor-title').fill('Stored');
    await page.getByTestId('editor-save').click();
    const play = (await page.getByTestId('editor-play-saved').getAttribute('href'))!;
    await page.getByTestId('editor-close').click();

    await start(page, 'cryptogram');
    await page.getByTestId('editor-title').fill('In the making');
    await page.goto(`./${play}`);
    const edit = page.getByTestId('editor-edit-open');
    await edit.click();
    await expect(page.getByTestId('editor-playing')).toContainText('“In the making” is still being made');
    await page.goto('./#/editor');
    await expect(page.getByTestId('editor-title')).toHaveValue('In the making');
    await page.goto(`./${play}`);
    await edit.click();
    await page.getByTestId('editor-edit-open-confirm').click();
    await expect(page.getByTestId('editor-title')).toHaveValue('Stored');
    // nothing is unsaved now, so nothing is asked
    await page.goto(`./${play}`);
    await edit.click();
    await expect(page.getByTestId('editor-title')).toHaveValue('Stored');
  });
});

// ------------------------------------------------------------------------------------------------ print (F06, §36)

test('a workbook of 25 arithmetic crosswords is built with the most puzzles per page that are offered', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await open(page, '#/workbook');
  const section = page.getByTestId('wb-section').first();
  const set = (label: string, value: string) =>
    section.getByRole('combobox', { name: label, exact: true }).selectOption(value);
  await set('Puzzle type', 'logic');
  await section.getByTestId('wb-logic-kind').selectOption('arithcross');
  await set('Difficulty', '4');
  await set('Quantity', '25');
  const per = section.getByTestId('wb-per-page');
  const most = (await per.locator('option').allTextContents()).at(-1)!;
  expect(Number(most)).toBeGreaterThan(1);
  await per.selectOption(most);
  await page.getByTestId('wb-build').click();
  await expect(page.getByTestId('pdf-preview')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('wb-shortfall')).toHaveCount(0);
});

test('the first visit goes straight to the workbook; without a connection it can be printed all the same', async ({
  page,
  context,
}) => {
  await open(page, '#/workbook');
  // the fonts of the print are kept as soon as the service worker answers for the page
  const kept = () =>
    page.evaluate(
      async () =>
        (await (await caches.open('algevia-fonts')).keys()).filter((r) => /400-normal[^/]*\.woff$/.test(r.url)).length,
    );
  await expect.poll(kept, { timeout: 60_000 }).toBeGreaterThanOrEqual(2);
  await (await context.newCDPSession(page)).send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.getByTestId('wb-build').click();
  await expect(page.getByTestId('pdf-preview')).toBeVisible({ timeout: 120_000 });
});

// ------------------------------------------------------------------------------------------------ small screens

test.describe('phone with a touch screen', () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
  for (const lang of ['ar', 'en'] as const)
    test(`${lang}: the new pages fit 360 px and every cell stays square`, async ({ page }) => {
      await open(page, '#/pack', lang, lang === 'ar' ? { theme: 'dark' } : {});
      await expect(page.getByTestId('pack-item')).toHaveCount(5);
      await noOverflow(page, 'pack');
      await page.goto('./#/editor');
      await expect(page.getByTestId('editor-matrix')).toBeVisible();
      await noOverflow(page, 'editor');
      for (const kind of [
        'sudoku',
        'crossword',
        'wordsearch',
        'nonogram',
        'futoshiki',
        'cryptarithm',
        'cryptogram',
        'anagram',
      ]) {
        await page.getByTestId('editor-kind').selectOption(kind);
        await page.getByTestId('editor-new').click();
        await expect(page.getByTestId('editor-form')).toBeVisible();
        await noOverflow(page, `editor ${kind}`);
        await page.getByTestId('editor-close').click();
      }
      // the boards of the older pages: a touch screen used to stretch their cells to the size of a button
      for (const route of ['sudoku', 'crosswords']) {
        await page.goto(`./#/${route}`);
        await expect(page.getByTestId('sudoku-play')).toHaveCount(0); // the address changes before the page
        if (route === 'crosswords') await page.locator('select').nth(1).selectOption('5'); // the widest board
        await page.getByRole('button', { name: lang === 'ar' ? 'توليد' : 'Generate', exact: true }).click();
        await page
          .getByTestId(route === 'sudoku' ? 'sudoku-solve' : 'cw-solve')
          .first()
          .click();
        const cells = page.getByTestId(route === 'sudoku' ? 'sudoku-play' : 'crossword-play').locator('input');
        await expect(cells.first()).toBeVisible();
        for (const [w, h] of await cells.evaluateAll((x) =>
          x.map((e) => e.getBoundingClientRect()).map((b) => [b.width, b.height]),
        ))
          expect(Math.abs(w - h), route).toBeLessThan(3);
        await noOverflow(page, route);
      }
      for (const kind of ['chess', 'cryptogram', 'anagram', 'arithcross', 'mental'])
        for (const level of [1, 5]) {
          await page.goto(`./#/logic?k=${kind}&l=${level}&s=phone&g=${lang}`);
          await expect(id(page)).toHaveText(new RegExp(`-L${level}-[0-9A-F]{8}$`));
          await expect(page.getByTestId('logic-play')).toHaveAttribute('data-kind', kind);
          await noOverflow(page, `${kind} L${level}`);
          if (kind === 'cryptogram') {
            // every tile can be seen and hit; a word is cut only if it is longer than a line of the smallest tiles
            const words = await page
              .getByTestId('cryptogram-text')
              .evaluate((e) =>
                [...e.children].map((w) => [...w.children].map((x) => x.getBoundingClientRect().toJSON() as DOMRect)),
              );
            for (const tile of words.flat()) {
              expect(tile.width).toBeGreaterThanOrEqual(24);
              expect(tile.left).toBeGreaterThanOrEqual(0);
              expect(tile.right).toBeLessThanOrEqual(360);
            }
            for (const w of words)
              if (w.length <= 11) expect(new Set(w.map((x) => Math.round(x.top))).size, 'lines of a word').toBe(1);
          }
          const cells = page.locator(
            '[data-testid="chess-board"] [data-square], [data-testid="arithcross-grid"] [data-cell]',
          );
          if (kind !== 'chess' && kind !== 'arithcross') continue;
          const box = await cells.evaluateAll((x) =>
            x.map((e) => e.getBoundingClientRect()).map((b) => [b.width, b.height]),
          );
          expect(box.length).toBeGreaterThan(4);
          for (const [w, h] of box) {
            expect(Math.abs(w - h), kind).toBeLessThan(1.5);
            expect(w, kind).toBeGreaterThanOrEqual(24);
          }
        }
    });
  // Release AA: boards that are painted by dragging. The first finger may already have painted when the second one lands.
  for (const board of ['nonogram', 'mines', 'wordsearch'] as const)
    test(`two fingers enlarge the board and change nothing on it: ${board}`, async ({ page }) => {
      await open(page, board === 'wordsearch' ? '#/wordsearch' : `#/logic?k=${board}&l=5&s=pinch`);
      if (board === 'wordsearch') await page.getByTestId('ws-generate').click();
      const cells = page.locator(board === 'wordsearch' ? '[data-testid=ws-grid] [data-r]' : '[data-cell]');
      const cell = cells.nth(38); // no number in the minefield
      await cell.waitFor();
      await cell.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      // the frame of the selected cell may move, the marks may not
      const state = () =>
        cells.evaluateAll((x) => x.map((e) => `${e.ariaLabel}|${/bg-(?!surface)[\w/-]+/.exec(e.className)?.[0]}`));
      const before = await state();
      const { x, y, width, height } = (await cell.boundingBox())!;
      const [a, b] = [x + width / 2, y + height / 2];
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: points.map(([px, py], n) => ({ x: px, y: py, id: n })),
        });
      await touch('touchStart', [a, b]);
      await touch('touchStart', [a, b], [a + 40, b + 40]);
      for (let k = 1; k <= 12; k++) {
        await touch('touchMove', [a - 4 * k, b - 4 * k], [a + 40 + 4 * k, b + 40 + 4 * k]);
        await page.evaluate(() => new Promise(requestAnimationFrame));
      }
      await touch('touchEnd');
      await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBeGreaterThan(1.5);
      expect(await state()).toEqual(before);
      // one finger still marks
      if (board === 'wordsearch') return;
      const box = (await cell.boundingBox())!;
      await touch('touchStart', [box.x + box.width / 2, box.y + box.height / 2]);
      await touch('touchEnd');
      await expect.poll(state).not.toEqual(before);
    });
});
