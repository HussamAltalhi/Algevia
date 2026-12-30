// Algevia 4.0 Release Z (D-89) in the browser: search, notebook, bookmarks, reading progress, focus mode, shortcuts, related
// topics (G01–G05, G08, G10). Offline content (G07) is in offline.spec.ts, Home (G09) in personal.spec.ts and design-system.spec.ts,
// unfinished puzzles on two devices (G06) in tests/cloud/puzzles.spec.ts. At the end: two tabs, and a browser that does not store.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { LearnIndex } from '../../src/learn/types.ts';

const index = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../public/data/learn/manifest.json', import.meta.url)), 'utf8'),
) as LearnIndex;

async function open(page: Page, hash: string, settings: Record<string, unknown> = { language: 'en' }) {
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    localStorage.setItem('algevia:v2:settings', JSON.stringify(s));
    sessionStorage.setItem('seeded', '1');
  }, settings);
  await page.goto(`./#/${hash}`);
}
interface Row {
  id: string;
  kind: string;
  data: Record<string, unknown>;
}
/** Everything of one kind in the results database, as the application stored it. */
const stored = (page: Page, store: 'items' | 'sessions', kind?: string) =>
  page.evaluate(
    async ([s, k]) => {
      // a device that has stored nothing has no database, and a test must not create it
      if (!(await indexedDB.databases()).some((d) => d.name === 'algevia-results')) return [];
      return new Promise<Row[]>((ok, no) => {
        const r = indexedDB.open('algevia-results');
        r.onerror = () => no(r.error);
        r.onsuccess = () => {
          const g = r.result.transaction(s!).objectStore(s!).getAll();
          g.onsuccess = () => {
            r.result.close();
            ok((g.result as Row[]).filter((x) => !k || x.kind === k));
          };
          g.onerror = () => no(g.error);
        };
      });
    },
    [store, kind] as const,
  );
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

// ------------------------------------------------------------------ G01

test('G01: one search finds lessons, terms, formulas, exercises, tools and own notes in both languages; the query stays here', async ({
  page,
}) => {
  const sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));
  await open(page, 'workspace');
  await page.getByTestId('ws-new-note').click();
  await page.getByTestId('note-title').fill('My quokka note');
  await page.getByTestId('note-save-ws').click();
  await expect(page.getByTestId('note')).toHaveCount(1);
  const input = page.getByTestId('search-input');
  for (const [q, hit] of [
    ['determinant of a 2x2', 'les-det-2x2'],
    ['المحدد', 'trm-determinant'],
    ['bayes', 'fml-bayes'],
    ['C04', 'C04'],
    ['quokka', 'note:'],
    ['subnet', 'subnet'],
    ['kakuro', 'kakuro'],
    ['eigenvalus', 'eigenval'], // one typing error
  ] as const) {
    await page.keyboard.press('Control+k');
    await input.fill(q);
    await expect(page.locator(`[data-hit*="${hit}"]`).first(), q).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(input).toHaveCount(0);
  }
  // another address (the Back button of a phone) closes it
  await page.keyboard.press('Control+k');
  await expect(input).toBeVisible();
  await page.goto('./#/math');
  await expect(input).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await input.fill('quokka');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/workspace\?n=/);
  await expect(page.getByTestId('note')).toBeFocused();
  await page.keyboard.press('Control+k');
  await input.fill('qqqqqqqq');
  await expect(page.getByRole('status').filter({ hasText: 'Nothing found' })).toBeVisible();
  expect(sent.filter((x) => /quokka|kakuro|eigenvalus|qqqq|bayes/i.test(decodeURIComponent(x)))).toEqual([]);
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })),
  ).not.toMatch(/quokka|qqqq/);
});

// ------------------------------------------------------------------ G02

test('G02: a note with formatting, a formula, tags and links; what looks like HTML is text', async ({ page }) => {
  let alerted = false;
  page.on('dialog', (d) => {
    alerted = true;
    void d.dismiss();
  });
  await open(page, 'learn?l=les-det-2x2');
  await page.getByTestId('content-notes').click();
  const dialog = page.getByTestId('content-notes-dialog');
  await expect(dialog.getByTestId('note-link')).toHaveText(/2.2/); // the lesson is already referred to
  await dialog.getByTestId('note-title').fill('Signs');
  const body = dialog.getByTestId('note-body');
  await body.fill('minus');
  await body.press('Control+a');
  await body.press('Control+b');
  await expect(body).toHaveValue('**minus**');
  await body.press('Control+End');
  await body.pressSequentially(
    '\n\n- $a^2$ \n- <img src=x onerror=alert(1)>\n\n[bad](javascript:alert(2)) https://a.example/x',
  );
  await dialog.getByTestId('note-tags').fill('Exam, matrices');
  await dialog.getByRole('tab', { name: 'Preview' }).click();
  await expect(dialog.getByTestId('note-preview').locator('strong')).toHaveText('minus');
  await dialog.getByTestId('note-save-ws').click();
  await expect(dialog.getByTestId('note')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('content-notes')).toContainText('1');
  await page.goto('./#/workspace');
  const note = page.getByTestId('note');
  await expect(note.locator('.katex')).toHaveCount(1);
  await expect(note.locator('img, script, a[href^="javascript"]')).toHaveCount(0);
  await expect(note).toContainText('<img src=x onerror=alert(1)>');
  await expect(note.getByRole('link', { name: 'https://a.example/x' })).toHaveAttribute('rel', /noreferrer/);
  await expect(note.getByTestId('note-tag')).toHaveText(['#Exam', '#matrices']);
  await note.getByTestId('note-link').getByRole('link').click();
  await expect(page).toHaveURL(/l=les-det-2x2/);
  expect(alerted).toBe(false);
  // notes are no evidence of learning
  expect(await stored(page, 'sessions')).toEqual([]);
});

test('G02: search, tags, order and pin; an old note stays plain; what was being written is still there after another page', async ({
  page,
}) => {
  await open(page, 'workspace');
  await page.getByTestId('ws-new-note').click();
  await page.getByTestId('note-title').fill('First');
  await page.getByTestId('note-save-ws').click();
  await expect(page.getByTestId('note')).toHaveCount(1);
  // a note as version 3.5 stored it, instead of that one
  await page.evaluate(
    () =>
      new Promise<void>((ok, no) => {
        const r = indexedDB.open('algevia-results');
        r.onsuccess = () => {
          const tx = r.result.transaction('items', 'readwrite');
          tx.objectStore('items').clear();
          tx.objectStore('items').put({ id: 'note:01OLD', kind: 'note', updatedAt: 1, data: { title: 'Old', text: 'a *b* **c**', createdAt: 1 } }); // prettier-ignore
          tx.oncomplete = () => {
            r.result.close();
            ok();
          };
          tx.onerror = () => no(tx.error);
        };
      }),
  );
  await page.reload();
  const note = page.getByTestId('note');
  await expect(note).toContainText('a *b* **c**');
  await note.getByTestId('note-edit').click();
  await note.getByTestId('note-body').fill('a *b* **d**');
  await note.getByTestId('note-save-ws').click();
  await expect(note).toContainText('a *b* **d**');
  expect((await stored(page, 'items', 'note'))[0]!.data).toEqual({ title: 'Old', text: 'a *b* **d**', createdAt: 1 });
  for (const [title, tags] of [
    ['Apple', 'fruit'],
    ['Zinc', 'metal, Fruit'],
  ] as const) {
    await page.getByTestId('ws-new-note').click();
    await page.getByTestId('note-title').fill(title);
    await page.getByTestId('note-tags').fill(tags);
    await page.getByTestId('note-save-ws').click();
    await expect(note.filter({ hasText: title })).toHaveCount(1);
  }
  const titles = note.getByRole('heading');
  await expect(titles).toHaveText(['Zinc', 'Apple', 'Old']);
  await page.getByTestId('note-order').selectOption('title');
  await expect(titles).toHaveText(['Apple', 'Old', 'Zinc']);
  await note.filter({ hasText: 'Zinc' }).getByTestId('note-pin').click();
  await expect(titles).toHaveText(['Zinc', 'Apple', 'Old']);
  await page.getByTestId('note-tag-filter').selectOption('fruit');
  await expect(titles).toHaveText(['Zinc', 'Apple']);
  await page.getByTestId('note-search').fill('zin');
  await expect(titles).toHaveText(['Zinc']);
  await page.getByTestId('note-search').fill('nothing here');
  await expect(page.getByText('No note matches.')).toBeVisible();
  // a draft survives a visit elsewhere
  await page.getByTestId('ws-new-note').click();
  await page.getByTestId('note-title').fill('Half written');
  await page.goto('./#/history');
  await expect(page.getByTestId('note-title')).toHaveCount(0);
  await page.goto('./#/workspace');
  await expect(page.getByTestId('note-title')).toHaveValue('Half written');
});

test('G02: an export is imported on an empty device; the file is shown first, and a foreign file is refused', async ({
  page,
}) => {
  await open(page, 'workspace');
  await page.getByTestId('ws-new-note').click();
  await page.getByTestId('note-title').fill('Travels');
  await page.getByTestId('note-save-ws').click();
  await expect(page.getByTestId('note')).toHaveCount(1);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ws-export').click()]);
  const text = readFileSync(await file.path(), 'utf8');
  await page.getByTestId('note-delete').click();
  await page.getByTestId('note-delete-confirm').click();
  await expect(page.getByTestId('note')).toHaveCount(0);
  const choose = (name: string, body: string) =>
    page.getByTestId('ws-import-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) });
  await choose('other.json', '{"a":1}');
  await expect(page.getByTestId('transfer-error')).toBeVisible();
  await choose('mine.json', text);
  const row = page.getByTestId('transfer').locator('tr[data-kind=note]');
  await expect(row.locator('td[data-fate=new]')).toHaveText('1');
  await expect(page.getByTestId('note')).toHaveCount(0); // nothing written yet
  await page.getByTestId('transfer-go').click();
  await expect(page.getByTestId('note')).toContainText('Travels');
  await choose('mine.json', text);
  await expect(row.locator('td[data-fate=same]')).toHaveText('1');
  await expect(page.getByTestId('transfer-go')).toHaveCount(0);
});

test('G02: a note that was changed or deleted elsewhere while it was edited: both texts stay', async ({
  page,
  context,
}) => {
  await open(page, 'workspace');
  await page.getByTestId('ws-new-note').click();
  await page.getByTestId('note-title').fill('Shared');
  await page.getByTestId('note-body').fill('one');
  await page.getByTestId('note-save-ws').click();
  const note = page.getByTestId('note');
  await expect(note).toHaveCount(1);
  await note.getByTestId('note-edit').click();
  await note.getByTestId('note-body').fill('mine');
  // another tab
  const other = await context.newPage();
  await other.goto('./#/workspace');
  await other.getByTestId('note-edit').click();
  await other.getByTestId('note-body').fill('theirs');
  await other.getByTestId('note-save-ws').click();
  await expect(other.getByTestId('note')).toContainText('theirs');
  // a visit to another page: the note says that something is not saved
  await page.goto('./#/history');
  await expect(note).toHaveCount(0);
  await page.goto('./#/workspace');
  await expect(note.getByTestId('note-draft')).toBeVisible();
  await note.getByTestId('note-edit').click();
  await expect(note.getByTestId('note-body')).toHaveValue('mine');
  await note.getByTestId('note-save-ws').click();
  await expect(note).toHaveCount(2);
  await expect(page.getByTestId('toast')).toContainText('a note of its own');
  expect(new Set((await stored(page, 'items', 'note')).map((n) => n.data.text))).toEqual(new Set(['mine', 'theirs']));
  // deleted in the other tab while it is edited here
  await note.filter({ hasText: 'mine' }).getByTestId('note-edit').click();
  await page.getByTestId('note-body').fill('still mine');
  const theirs = other.getByTestId('note').filter({ hasText: 'mine' });
  await theirs.getByTestId('note-delete').click();
  await theirs.getByTestId('note-delete-confirm').click();
  await expect(other.getByTestId('note')).toHaveCount(1);
  const lost = page.getByTestId('note-lost');
  await expect(lost.getByTestId('note-body')).toHaveValue('still mine');
  await lost.getByTestId('note-save-ws').click();
  await expect(lost).toHaveCount(0);
  await expect(note.filter({ hasText: 'still mine' })).toHaveCount(1);
  await expect(note).toHaveCount(2);
});

// ------------------------------------------------------------------ G03

test('G03: bookmarks on lessons, paths, concepts, formulas, terms and tools; favourite exercises stay as they are', async ({
  page,
}) => {
  await open(page, 'learn?l=les-det-2x2');
  const mark = page.getByTestId('bookmark');
  for (const hash of [
    'learn?l=les-det-2x2',
    `paths?p=${index.paths[0]!.id}`,
    'concepts?c=con-det-2x2',
    'formulas?f=fml-bayes',
    'glossary?t=trm-determinant',
    'tools?l=subnet-calculator',
  ]) {
    await page.goto(`./#/${hash}`);
    const type = {
      learn: 'lesson',
      paths: 'path',
      concepts: 'concept',
      formulas: 'formula',
      glossary: 'term',
      tools: 'lab',
    }[hash.split('?')[0]!]!;
    const id = hash.split('=')[1]!;
    const b = page.locator(`[data-bookmark="${type}:${id}"]`);
    await expect(b, hash).toHaveAttribute('aria-pressed', 'false');
    await b.click();
    await expect(b, hash).toHaveAttribute('aria-pressed', 'true');
  }
  await page.goto('./#/favorites');
  const rows = page.getByTestId('bookmark-row');
  await expect(rows).toHaveCount(6);
  await expect(page.getByTestId('bookmarks')).toBeVisible();
  await page.reload();
  await expect(rows).toHaveCount(6);
  await rows.first().getByRole('link').first().click();
  await expect(page).toHaveURL(/#\/(learn|paths|concepts|formulas|glossary|tools)\?/);
  await page.goto('./#/favorites');
  await rows.first().getByTestId('bookmark').click();
  await expect(rows).toHaveCount(5);
  await expect(mark).toHaveCount(5);
  expect(await stored(page, 'sessions')).toEqual([]);
});

// ------------------------------------------------------------------ G04

test('G04: a lesson goes on where reading stopped; finishing it is separate from mastery', async ({ page }) => {
  await open(page, 'learn?l=les-det-2x2');
  const part = page.locator('[data-part=e1]');
  await part.waitFor();
  await expect
    .poll(async () => {
      await part.evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - innerHeight / 3 + 20));
      await page.waitForTimeout(2500); // the time a reader has to stay
      return ((await stored(page, 'items', 'lesson'))[0]?.data.place as { part?: string } | undefined)?.part;
    })
    .toBe('e1');
  await page.goto('./#/learn');
  await page.getByTestId('learn-continue').getByRole('link').first().click();
  await expect(page).toHaveURL(/at=e1/);
  await expect(part).toBeInViewport();
  await expect(part).toBeFocused();
  await page.goto('./#/dashboard');
  await expect(part).toHaveCount(0);
  await page.goto('./#/learn?l=les-det-2x2');
  await expect(page.getByTestId('lesson-resume')).toHaveAttribute('data-part-name', 'e1');
  await page.getByTestId('lesson-resume').click();
  await expect(part).toBeInViewport();
  await page.getByTestId('lesson-finish').click();
  await expect(page.getByTestId('lesson-resume')).toHaveCount(0);
  await page.goto('./#/learn');
  await expect(page.getByTestId('learn-continue')).toHaveCount(0);
  expect(await stored(page, 'sessions')).toEqual([]);
  await page.goto('./#/concepts?c=con-det-2x2');
  await expect(page.getByTestId('concept')).toContainText('Read');
  await expect(page.getByTestId('concept')).not.toContainText('Practised');
});

test('G04: the place moves only with the reader: not by a jump, and not by a look at the beginning', async ({
  page,
}) => {
  const place = async () =>
    ((await stored(page, 'items', 'lesson'))[0]?.data.place as { part?: string } | undefined)?.part;
  // the part is short, so the reading line stands on the next one after the jump
  await open(page, 'learn?l=les-det-2x2&at=objectives');
  await expect(page.locator('[data-part=objectives]')).toBeFocused();
  await page.waitForTimeout(3000);
  expect(await place()).toBeUndefined();
  const show = (part: string) =>
    page
      .locator(`[data-part=${part}]`)
      .evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - innerHeight / 3 + 20));
  await show('e2');
  await expect.poll(place, { timeout: 6000 }).toBe('e2');
  // opened again: a look at the beginning changes neither the stored place nor the way back to it
  await page.goto('./#/dashboard');
  await expect(page.locator('[data-part]')).toHaveCount(0);
  await page.goto('./#/learn?l=les-det-2x2');
  const resume = page.getByTestId('lesson-resume');
  await expect(resume).toHaveAttribute('data-part-name', 'e2');
  await show('s1');
  await page.waitForTimeout(3000);
  expect(await place()).toBe('e2');
  // reading on moves the stored place, and the button still leads to where the last visit ended
  await show('e3');
  await expect.poll(place, { timeout: 6000 }).toBe('e3');
  await expect(resume).toHaveAttribute('data-part-name', 'e2');
});

test('G04: a path that was begun goes on with its next lesson, read as part of the path', async ({ page }) => {
  const path = index.paths.find((p) => p.lessons.length > 2)!;
  await open(page, `paths?p=${path.id}`);
  await page.locator(`[data-lesson=${path.lessons[0]}]`).first().click();
  await expect(page).toHaveURL(new RegExp(`l=${path.lessons[0]}&p=${path.id}`));
  await page.getByTestId('lesson-finish').click();
  await page.goto('./#/learn');
  const row = page.getByTestId('learn-continue').locator(`[data-path=${path.id}]`);
  await expect(row).toContainText(`1 of ${path.lessons.length}`);
  await row.getByRole('link').last().click();
  await expect(page).toHaveURL(new RegExp(`l=${path.lessons[1]}&p=${path.id}`));
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').last()).toHaveAttribute(
    'href',
    `#/paths?p=${path.id}`,
  );
});

// ------------------------------------------------------------------ G05, G08

test('G05: focus mode shows the page alone; Escape and the button leave it; a reload never starts in it', async ({
  page,
}) => {
  await open(page, 'learn?l=les-det-2x2');
  const menu = page.getByRole('navigation', { name: 'Menu' });
  const leave = page.getByTestId('focus-leave');
  await page.getByTestId('focus-enter').click();
  await expect(menu).toBeHidden();
  await expect(page.locator('header.on-bar')).toBeHidden();
  await expect(page.getByTestId('crumbs')).toBeHidden();
  await expect(leave).toBeFocused();
  await expect(page.getByTestId('lesson-finish')).toBeVisible(); // what the page can do stays
  // a dialog uses the first Escape for itself
  await page.getByTestId('content-notes').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('note-editor')).toHaveCount(0);
  await expect(leave).toBeVisible();
  // it stays from page to page
  await page.getByTestId('lesson-next').click();
  await expect(page).not.toHaveURL(/les-det-2x2/);
  await expect(menu).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(menu).toBeVisible();
  await page.getByTestId('focus-enter').click();
  await leave.press('Enter');
  await expect(page.getByTestId('focus-enter')).toBeFocused();
  await page.keyboard.press('f');
  await expect(menu).toBeHidden();
  await page.reload();
  await expect(menu).toBeVisible();
  // on a board, Escape first gives up what was chosen
  await page.goto('./#/logic?k=chess&l=1&s=esc');
  const board = page.getByTestId('chess-board');
  await board.waitFor();
  await page.getByTestId('focus-enter').click();
  const own = board.locator('[data-square]:not([aria-disabled=true])');
  await own.first().focus();
  const chosen = board.locator('[aria-selected=true]');
  for (let i = 0; i < 64 && (await chosen.count()) === 0; i++) {
    await own.nth(i).focus();
    await page.keyboard.press('Enter');
  }
  await expect(chosen).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(chosen).toHaveCount(0);
  await expect(leave).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(leave).toHaveCount(0);
  // on a phone, too, the button has a line of its own: no word of the page stands under it (D-90)
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('./#/learn?l=les-det-2x2');
  await page.getByTestId('lesson').waitFor();
  await page.getByTestId('focus-enter').click();
  for (const y of [0, 700, 1900]) {
    await page.evaluate((top) => scrollTo(0, top), y);
    await expect(leave).toBeInViewport({ ratio: 1 });
    const covered = await leave.evaluate((b) => {
      const at = b.getBoundingClientRect().top + b.getBoundingClientRect().height / 2;
      const bar = b.parentElement!;
      return [8, innerWidth / 3, innerWidth / 2, innerWidth - 8].filter(
        (x) => !bar.contains(document.elementFromPoint(x, at)),
      );
    });
    expect(covered, `scrolled to ${y}`).toEqual([]);
  }
});

test('G08: the list with "?", pages with G, lesson keys; nothing while typing, on a board, in a dialog or when turned off', async ({
  page,
}) => {
  await open(page, 'dashboard');
  const list = page.getByTestId('shortcuts');
  const leave = page.getByTestId('focus-leave');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.keyboard.press('?');
  await expect(list.getByTestId('shortcut-list')).toContainText('Next lesson');
  await page.keyboard.press('f'); // the dialog is open
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(leave).toHaveCount(0);
  await page.keyboard.press('g');
  await page.keyboard.press('l');
  await expect(page).toHaveURL(/#\/learn$/);
  await page.goto('./#/learn?l=les-det-2x2');
  await expect(page.getByTestId('bookmark')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('b');
  await expect(page.getByTestId('bookmark')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('n');
  await expect(page).not.toHaveURL(/les-det-2x2/);
  await expect(page.getByTestId('lesson')).not.toHaveAttribute('data-lesson', 'les-det-2x2');
  await page.keyboard.press('p');
  await expect(page).toHaveURL(/les-det-2x2/);
  // an Arabic keyboard types ب on the key F
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ب', code: 'KeyF', bubbles: true, cancelable: true }))); // prettier-ignore
  await expect(leave).toBeVisible();
  await page.keyboard.press('f');
  await expect(leave).toHaveCount(0);
  // typing
  await page.goto('./#/workspace');
  await page.getByTestId('ws-new-note').click();
  await page.getByTestId('note-title').pressSequentially('f? gl b');
  await expect(page.getByTestId('note-title')).toHaveValue('f? gl b');
  // a board whose letters are its own
  await page.goto('./#/logic?k=cryptogram&l=1&s=keys&g=en');
  const text = page.getByTestId('cryptogram-text');
  await text.locator('[tabindex="0"]').first().focus();
  for (const k of ['f', 'g', 'l', '?']) await page.keyboard.press(k);
  await expect(page).toHaveURL(/#\/logic/);
  await expect(leave).toHaveCount(0);
  await expect(list).toHaveCount(0);
  // off means off
  await page.goto('./#/settings');
  await page.getByRole('checkbox', { name: 'Enable keyboard shortcuts' }).uncheck();
  await page.getByRole('heading', { level: 1 }).click();
  for (const k of ['f', '?', 'g', 'l', 'Control+k']) await page.keyboard.press(k);
  await expect(page).toHaveURL(/#\/settings/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(leave).toHaveCount(0);
});

test('G08: the keys of a lesson work from the moment it is shown', async ({ page }) => {
  await open(page, 'learn?l=les-det-2x2');
  await expect(page.getByTestId('lesson')).toBeVisible();
  // a quick reader: P in the very moment in which the next lesson appears
  await page.evaluate(() => {
    const press = (key: string) =>
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    new MutationObserver((_, me) => {
      const shown = document.querySelector('[data-lesson]')?.getAttribute('data-lesson');
      if (!shown || shown === 'les-det-2x2') return;
      me.disconnect();
      press('p');
      document.body.dataset.pressedOn = shown;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
    press('n');
  });
  await expect(page.locator('body')).toHaveAttribute('data-pressed-on', /^les-/);
  await expect(page).toHaveURL(/l=les-det-2x2/);
});

test('G02, A10: what is typed right after a mark or a symbol stands where it belongs, also when the page is drawn late', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => frame(() => setTimeout(() => f(performance.now()), 500));
  });
  await open(page, 'workspace');
  await page.getByTestId('ws-new-note').click();
  const body = page.getByTestId('note-body');
  await body.fill('minus');
  await body.press('Control+a');
  await body.press('Control+b');
  await body.press('End');
  await body.pressSequentially(' one two', { delay: 120 });
  await expect(body).toHaveValue('**minus** one two');
  // the chosen word stays chosen between its marks
  await body.press('Control+a');
  await page.getByTestId('note-f-italic').click();
  await body.pressSequentially('new');
  await expect(body).toHaveValue('*new*');

  await page.goto('./#/tutor?k=boolean');
  const line = page.getByTestId('tutor-line-0');
  await line.fill('ab');
  await line.press('Home');
  await line.press('ArrowRight');
  await page.getByRole('button', { name: '∧', exact: true }).click();
  await line.pressSequentially('c');
  await expect(line).toHaveValue('a∧cb');
});

for (const language of ['en', 'ar'])
  test(`Release Z parts in ${language}: complete texts and no sideways scroll at 360 px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, 'learn?l=les-det-2x2', { language });
    await page.getByTestId('bookmark').click();
    await page.getByTestId('content-notes').click();
    const dialog = page.getByTestId('content-notes-dialog');
    await dialog.getByTestId('note-title').fill('x'.repeat(80));
    await dialog.getByTestId('note-tags').fill('one, two, '.repeat(5) + 'y'.repeat(24));
    await dialog.getByTestId('note-link-add').click();
    await dialog.getByTestId('search-input').fill('a');
    await expect(dialog.getByRole('option')).toHaveCount(12);
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
    await dialog.getByTestId('note-save-ws').click();
    await expect(dialog.getByTestId('note')).toHaveCount(1);
    await page.keyboard.press('Escape');
    // an address, and what is opened there
    for (const [hash, ...closed] of [
      ['workspace'],
      ['favorites'],
      ['learn'],
      ['learn?d=dom-math'],
      ['offline', 'offline-lessons', 'offline-exercises'],
      ['labs?l=probability'],
      ['cs?c=CS01', 'related-link'],
    ]) {
      await page.goto(`./#/${hash}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      for (const x of closed) await page.getByTestId(x).locator('summary, button').first().click();
      await expect(page.locator('main')).not.toContainText(/\b(note|bm|search|tr|learn|learnlink|labs|off|ws)\.[a-z]+/);
      expect(await wide(page), hash).toBe(true);
    }
  });

test('G10: related topics on a lesson, an exercise category and a laboratory lead to published lessons', async ({
  page,
}) => {
  await open(page, 'learn?l=les-det-2x2');
  const related = page.getByTestId('related');
  await expect(related.getByTestId('related-before').getByRole('link').first()).toBeVisible();
  const next = related.getByTestId('related-after').getByRole('link').first();
  const title = (await next.innerText()).trim();
  await next.click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  // the relation read backwards leads back
  await expect(related.getByTestId('related-before').locator('[data-lesson=les-det-2x2]')).toBeVisible();

  await page.goto('./#/math?c=C07');
  await page.getByTestId('related-link').getByText('Related topics').click();
  const exercises = related.getByTestId('related-exercises').getByRole('link');
  await expect(exercises.first()).toBeVisible();
  const c = (await exercises.first().getAttribute('data-category'))!;
  expect(c).not.toBe('C07');
  await exercises.first().click();
  await expect(page.locator('main select').first()).toHaveValue(c);

  await page.goto('./#/labs?l=probability');
  const lab = page.getByTestId('lab-links').getByRole('region', { name: 'Leads to' }).getByRole('link');
  await lab.first().click();
  await expect(page.getByTestId('example').first()).toBeVisible();
});

test('a Computer Science exercise of the published set stays in the favourites and can be opened again', async ({
  page,
}) => {
  // until Release Z only mathematics was found by its identifier; the favourite was stored but never shown
  await open(page, 'cs?c=CS01');
  await page.getByRole('button', { name: 'New batch' }).click();
  const first = page.locator('[data-testid=exercise]').first();
  // a row far down is laid out late, and until then it has a text but no innerText
  const code = first.locator('code').first();
  await expect(code).toHaveText(/^\s*CS01-L\d-\d{6}\s*$/);
  const id = (await code.textContent())!.trim();
  await first.getByRole('button', { name: 'Favourite', exact: true }).click();
  await page.goto('./#/favorites');
  await expect(page.locator('main').getByText(id)).toBeVisible();
});

// ------------------------------------------------------------------ two tabs, and a browser that does not store

test('a puzzle that is open in another tab goes on there: it is not discarded, restarted or ended from here', async ({
  page,
  context,
}) => {
  await open(page, 'logic?k=futoshiki&l=1&s=keep1');
  const board = page.getByTestId('logic-play');
  const free = board.locator('[data-cell]:not(.font-bold)');
  await free.first().click();
  await page.keyboard.press('1');
  const session = async () => (await stored(page, 'sessions')) as unknown as { status: string }[];
  await expect.poll(async () => (await session()).map((s) => s.status)).toEqual(['active']);

  const other = await context.newPage();
  await open(other, 'workspace');
  const says = 'This puzzle is open in another tab. Close it there first.';
  for (const action of ['restart', 'discard']) {
    await other.getByTestId(`unfinished-${action}`).click();
    await other.getByTestId(`unfinished-${action}-confirm`).click();
    await expect(other.getByTestId('resume-problem')).toHaveText(says);
    await expect(other).toHaveURL(/#\/workspace/);
  }
  await other.goto('./#/dashboard');
  const end = async () => {
    await other.getByTestId('continue-end').click();
    await other.getByTestId('continue-end-confirm').click();
  };
  await end();
  await expect(other.getByTestId('continue-list').getByRole('status')).toHaveText(says);
  expect((await session()).map((s) => s.status)).toEqual(['active']);

  // once the other tab has left it, it can be ended here
  await page.goto('./#/dashboard');
  await expect(board).toHaveCount(0);
  // (that is when its last state is stored, a moment after the board has gone)
  const held = () => other.evaluate(async () => (await navigator.locks.query()).held!.map((l) => l.name));
  await expect.poll(held).not.toContainEqual(expect.stringMatching(/^algevia-puzzle:/));
  await end();
  await expect(other.getByTestId('continue-item')).toHaveCount(0);
  expect((await session()).map((s) => s.status)).toEqual(['completed']);
});

test('what the browser does not store stays in the tab; the app says so and stores it later', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...x: Parameters<typeof put>) {
      if ('full' in window) throw new DOMException('the storage is full', 'QuotaExceededError');
      return put.apply(this, x);
    };
  });
  const full = (on: boolean) =>
    page.evaluate((x) => void (x ? Object.assign(window, { full: 1 }) : delete (window as { full?: 1 }).full), on);
  // (a page that stores nothing by itself: the next save that works would store the rest, too)
  await open(page, 'formulas?f=fml-bayes');
  const bookmark = page.getByTestId('bookmark').first();
  await expect(bookmark).toBeVisible();
  await expect(page.getByTestId('unsaved')).toHaveCount(0);
  const kinds = async () => (await stored(page, 'items')).map((i) => i.kind);

  await full(true);
  await bookmark.click();
  await expect(page.getByTestId('unsaved')).toContainText('entries: 1');
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('unsaved-again').click();
  await expect(page.getByTestId('unsaved-again')).toBeEnabled();
  await expect(page.getByTestId('unsaved')).toContainText('entries: 1');
  expect(await kinds()).toEqual([]);

  await full(false);
  await page.getByTestId('unsaved-again').click();
  await expect(page.getByTestId('unsaved')).toHaveCount(0);
  expect(await kinds()).toEqual(['bookmark']);
  await page.reload();
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
});
