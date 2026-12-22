import { expect, test, type Page } from '@playwright/test';
import { ALL_ITEMS, ZONES } from '../../lib/game/curriculum';

const type = async (page: Page, ...lines: string[]) => {
  for (const l of lines) { await page.getByLabel('Command').fill(l); await page.keyboard.press('Enter'); }
};
/** Starts with these items already completed. */
const withProgress = (page: Page, items: string[]) => page.addInitScript(done => {
  if (!localStorage.getItem('gw:guest')) localStorage.setItem('gw:guest', JSON.stringify({ completedLessons: done }));
}, items);

let errors: string[];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => { expect(errors).toEqual([]); });

test('a visitor plays the demo, clears Init Valley and keeps progress after a reload', async ({ page }) => {
  await page.goto('/');
  for (const cmd of ['git commit -m "feat: find a sword"', 'git switch -c cave', 'git commit -m "feat: light a torch"', 'git switch main', 'git commit -m "feat: pick up a shield"', 'git merge cave']) {
    await page.getByRole('button', { name: cmd }).click();
  }
  await expect(page.getByText('That was a real merge')).toBeVisible();
  await page.getByRole('button', { name: 'Start the adventure' }).click();
  await page.getByRole('link', { name: 'First lesson' }).click();

  for (const l of ZONES[0].lessons) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(l.title);
    await page.getByRole('button', { name: 'Finish lesson' }).click();
  }
  await type(page, 'git init', 'cd ..', 'git clone https://github.com/gitworld/starter.git');
  await expect(page.getByRole('dialog')).toContainText('270 XP');

  // Leaving without pressing anything must not lose the win.
  await page.goto('/world');
  await expect(page.getByRole('link', { name: /Init Valley/ })).toContainText('Cleared');
  await expect(page.getByRole('link', { name: /Staging Plains/ })).toContainText('0 of 3 lessons');
  await page.reload();
  await expect(page.getByRole('link', { name: /Init Valley/ })).toContainText('Cleared');
  await page.goto('/profile');
  await expect(page.getByText('845', { exact: true })).toBeVisible();
});

test('the demo accepts typed commands and other routes', async ({ page }) => {
  await page.goto('/');
  await type(page, "git commit -m 'mine'", 'git branch cave', 'git checkout cave');
  await expect(page.getByText('You stand on cave now')).toBeVisible();
});

test('a merge conflict can be settled in the editor, as practice', async ({ page }) => {
  await page.goto('/challenge/merge?practice');
  await type(page, 'git merge feature-quest');
  await page.getByRole('button', { name: /banner\.txt/ }).click();
  await page.getByRole('button', { name: 'Keep both' }).click();
  await expect(page.getByLabel('Contents of banner.txt')).toHaveValue('The gate is open.\nBanner: gold\nBanner: crimson\nGuards: two\n');
  await page.getByRole('button', { name: 'Save file' }).click();
  await type(page, 'git add banner.txt', 'git commit');
  await expect(page.getByRole('heading', { name: 'Challenge complete' })).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByText('0 of 31')).toBeVisible();
});

test('nonsense never wins', async ({ page }) => {
  await page.goto('/challenge/merge?practice');
  await type(page, 'banana merge feature-quest');
  await expect(page.getByText('banana: command not found')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('locked and unknown pages say so', async ({ page }) => {
  for (const url of ['/zone/merge', '/lesson/init/git-init', '/challenge/master', '/challenge/init']) {
    await page.goto(url);
    await expect(page.locator('.notice'), url).toBeVisible();
  }
  for (const url of ['/zone/nowhere', '/lesson/init/git-merge', '/lesson/stage/constructor', '/challenge/constructor']) {
    expect((await page.goto(url))!.status(), url).toBe(404);
  }
  await page.goto('/login');
  await expect(page).toHaveURL('/');
});

test('damaged saved data does not break the game', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gw:guest', '{"scores":'));
  await page.goto('/world');
  await expect(page.getByRole('link', { name: /Init Valley/ })).toBeVisible();
});

test('finishing everything opens the end of the road', async ({ page }) => {
  await withProgress(page, ALL_ITEMS);
  await page.goto('/world');
  await expect(page.getByRole('link', { name: /Master trial/ })).toContainText('Won');
  await page.goto('/profile');
  await expect(page.getByRole('button', { name: 'Share on LinkedIn' })).toBeVisible();
});

test.describe('at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });
  test('no page scrolls sideways or has tiny text', async ({ page }) => {
    test.setTimeout(90_000);
    await withProgress(page, ALL_ITEMS);
    const urls = ['/', '/world', '/profile', ...ZONES.flatMap(z => [`/zone/${z.id}`, `/challenge/${z.id}`, ...z.lessons.map(l => `/lesson/${z.id}/${l.id}`)]), '/challenge/master'];
    for (const url of urls) {
      await page.goto(url);
      await page.locator('h1').first().waitFor({ state: 'attached' });
      await page.waitForFunction(() => !document.querySelector('.loading'));
      const found = await page.evaluate(() => {
        const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const small = [...document.querySelectorAll('main *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.textContent);
        return { wide, small };
      });
      expect(found, url).toEqual({ wide: 0, small: [] });
    }
  });
});
