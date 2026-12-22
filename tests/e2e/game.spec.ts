import { expect, test, type Page } from '@playwright/test';
import { ALL_ITEMS, ZONES } from '../../lib/game/curriculum';
import { CHECKS, TASKS } from '../../lib/content/practice';

const type = async (page: Page, ...lines: string[]) => {
  for (const l of lines) { await page.getByLabel('Command').fill(l); await page.keyboard.press('Enter'); }
};
/** Starts with these items already completed. */
const withProgress = (page: Page, items: string[]) => page.addInitScript(done => {
  if (!localStorage.getItem('gw:guest')) localStorage.setItem('gw:guest', JSON.stringify({ completedLessons: done }));
}, items);

/** Does what a lesson asks: the task by hand, then the question. */
const study = async (page: Page, id: string) => {
  for (const m of TASKS[id]?.solution ?? []) await type(page, m.run!);
  await page.getByRole('button', { name: CHECKS[id].options[CHECKS[id].answer], exact: true }).click();
  await page.getByRole('button', { name: 'Finish lesson' }).click();
};
const upTo = (zone: string) => ZONES.slice(0, ZONES.findIndex(z => z.id === zone)).flatMap(z => [...z.lessons.map(l => l.id), `challenge-${z.id}`]);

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
    await expect(page.getByRole('button', { name: 'Finish lesson' })).toBeDisabled();
    await study(page, l.id);
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Found a village');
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
  await expect(page.getByText('0 of 41')).toBeVisible();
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

test('a pull request goes from branch to merged', async ({ page }) => {
  const zone = ZONES.find(z => z.id === 'remote')!;
  await withProgress(page, [...upTo('remote'), ...zone.lessons.map(l => l.id)]);
  await page.goto('/challenge/remote');
  await type(page, 'git switch -c harbor-bell', 'echo "bronze" > bell.txt', 'git add .', 'git commit -m "feat: hang a bell"', 'git push -u origin harbor-bell');
  await page.getByRole('button', { name: 'Open pull request' }).click();
  await expect(page.getByText('Please mention it in README.md')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Merge pull request' })).toBeDisabled();
  await type(page, 'echo "It has a bell." >> README.md', 'git commit -am "docs: mention the bell"', 'git push');
  await page.getByRole('button', { name: 'Merge pull request' }).click();
  await type(page, 'git switch main', 'git pull');
  await expect(page.getByRole('dialog')).toContainText('Challenge complete');
  await expect(page.getByRole('dialog')).toContainText('The fog lifts over Lighthouse Point');
});

test('interactive rebase works through its editor', async ({ page }) => {
  await withProgress(page, [...upTo('rebase'), 'rebase-basics', 'git-rebase']);
  await page.goto('/lesson/rebase/interactive-rebase');
  await type(page, 'git rebase -i HEAD~3');
  await page.getByLabel('What to do with fix typo').selectOption('fixup');
  await page.getByRole('button', { name: 'Start rebase' }).click();
  await expect(page.getByText('Done, on your own.')).toBeVisible();
});

test('stuck players get the coach, then the worked answer', async ({ page }) => {
  await withProgress(page, ['install-git', 'what-is-git']);
  await page.goto('/lesson/init/git-init');
  await type(page, 'git status', 'git add .');
  await expect(page.getByText('This folder is not a repository yet')).toBeVisible();
  await page.getByRole('button', { name: 'Show me how' }).click();
  await expect(page.getByText('Try it again on your own')).toBeVisible();
});

test('practice brings lessons back, and starting over clears everything', async ({ page }) => {
  await withProgress(page, ['install-git', 'what-is-git', 'git-init']);
  await page.goto('/practice');
  await page.getByRole('button', { name: CHECKS['install-git'].options[0] }).click();
  await page.getByRole('button', { name: CHECKS['install-git'].options[1] }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: CHECKS['what-is-git'].options[1] }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await type(page, 'git init');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('Installing Git will come back tomorrow')).toBeVisible();
  await page.goto('/practice');
  await expect(page.getByText('Nothing to practise today')).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByText('375', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Yes, clear my progress' }).click();
  await expect(page.getByText('0 of 41')).toBeVisible();
});

test('the sandbox lets a teammate push', async ({ page }) => {
  await page.goto('/sandbox');
  await page.getByRole('button', { name: 'Shared with a team' }).click();
  await page.getByRole('button', { name: 'Have a teammate push' }).click();
  await type(page, 'git pull');
  await expect(page.locator('.graph-note')).toContainText('paint the crane');
});

test.describe('at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });
  const pages = ['/', '/world', '/profile', '/practice', '/sandbox', '/privacy', ...ZONES.flatMap(z => [`/zone/${z.id}`, `/challenge/${z.id}`, ...z.lessons.map(l => `/lesson/${z.id}/${l.id}`)]), '/challenge/master'];
  for (const part of [0, 1, 2]) test(`no page scrolls sideways or has tiny text, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(60_000);
    await withProgress(page, ALL_ITEMS);
    const urls = pages.filter((_, i) => i % 3 === part);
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
