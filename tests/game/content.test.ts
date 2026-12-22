import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { createWorld, currentFiles, exec, writeFiles } from '@/lib/git';
import { LESSON_BODY } from '@/lib/content/lessons';
import { LESSONS } from '@/lib/game/curriculum';

/** Steps written to show a refusal. Every other demo step must succeed. */
const REFUSALS = new Set(['git-init: git status', 'git-commit: git commit -m "feat: add map"', 'git-switch: git switch typo', 'force-push: git push']);

describe('lesson content', () => {
  it('exists for every lesson, and nothing else', () => { expect(Object.keys(LESSON_BODY).sort()).toEqual(LESSONS.map(l => l.id).sort()); });
  it.each(LESSONS.map(l => [l.id]))('%s demos run as described', id => {
    const refused: string[] = [];
    for (const b of LESSON_BODY[id]) {
      if (b.type === 'image') expect(existsSync(`public${b.src}`), b.src).toBe(true);
      if (b.type !== 'play') continue;
      let w = createWorld(b.demo.files, b.demo.setup);
      for (const s of b.demo.steps) {
        if (s.write) w = writeFiles(w, { ...currentFiles(w), ...s.write });
        const r = exec(w, s.run!);
        if (!r.ok) refused.push(`${id}: ${s.run}`);
        w = r.world;
      }
    }
    expect(refused).toEqual([...REFUSALS].filter(r => r.startsWith(id + ':')));
  });
});
