import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { createWorld } from '@/lib/git';
import { CHECKS, TASKS } from '@/lib/content/practice';
import { subcommands } from '@/lib/game/challenges';
import { play } from '@/lib/game/steps';
import { LESSON_BODY } from '@/lib/content/lessons';
import { LESSONS } from '@/lib/game/curriculum';

/** Steps written to show a refusal. Every other demo step must succeed. */
const REFUSALS = new Set(['git-init: git status', 'git-commit: git commit -m "feat: add map"', 'git-switch: git switch typo', 'force-push: git push', 'git-pull: git pull', 'push-refused: git push']);

describe('lesson content', () => {
  it('exists for every lesson, and nothing else', () => { expect(Object.keys(LESSON_BODY).sort()).toEqual(LESSONS.map(l => l.id).sort()); });
  it.each(LESSONS.map(l => [l.id]))('%s demos run as described', id => {
    const refused: string[] = [];
    for (const b of LESSON_BODY[id]) {
      if (b.type === 'image') expect(existsSync(`public${b.src}`), b.src).toBe(true);
      if (b.type !== 'play') continue;
      let w = createWorld(b.demo.files, b.demo.setup);
      for (const s of b.demo.steps) {
        const r = play(w, s);
        if (!r.ok) refused.push(`${id}: ${s.run}`);
        w = r.world;
      }
    }
    expect(refused).toEqual([...REFUSALS].filter(r => r.startsWith(id + ':')));
  });
});

describe('lesson tasks', () => {
  it.each(Object.keys(TASKS))('%s can be finished by its own worked answer, and not before', id => {
    const t = TASKS[id];
    let w = t.world();
    const ran: string[] = [];
    expect(t.goals.every(g => g.met(w, ran))).toBe(false);
    t.solution.forEach((m, i) => {
      const r = play(w, m);
      expect(r.ok || (id === 'push-refused' && i === 0), `${m.run}: ${r.out.map(o => o.text).join(' ')}`).toBe(true);
      w = r.world;
      if (r.ok && m.run) ran.push(...subcommands(m.run));
    });
    expect(t.goals.filter(g => !g.met(w, ran)).map(g => g.label)).toEqual([]);
  });
  it('every lesson has a question with a valid answer', () => {
    expect(Object.keys(CHECKS).sort()).toEqual(LESSONS.map(l => l.id).sort());
    for (const c of Object.values(CHECKS)) { expect(c.options[c.answer]).toBeTruthy(); expect(new Set(c.options).size).toBe(c.options.length); }
  });
  it('correct answers are not always in the same place', () => {
    const at = Object.values(CHECKS).map(c => c.answer);
    expect(new Set(at).size).toBe(3);
  });
});
