import { describe, expect, it } from 'vitest';
import { createWorld, exec, type World } from '@/lib/git';
import { CHALLENGES } from '@/lib/game/challenges';
import { advise } from '@/lib/game/coach';
import { TASKS } from '@/lib/content/practice';

const after = (w: World, ...lines: string[]) => { let x = w; for (const l of lines) x = exec(x, l).world; return advise(x, lines.at(-1)) ?? ''; };

describe('coach', () => {
  it('spots what is in the way', () => {
    expect(after(createWorld({ a: 'x\n' }), 'git add a')).toContain('git init');
    expect(after(createWorld({ a: 'x\n' }), 'git init', 'git commit -m x')).toContain('git add a');
    expect(after(CHALLENGES.merge.world(), 'git merge feature-quest')).toContain('edit banner.txt');
    expect(after(CHALLENGES.merge.world(), 'git merge feature-quest', 'git add .')).toContain('still has conflict markers');
    expect(after(CHALLENGES.merge.world(), 'git merge feature-quest', 'echo ok > banner.txt', 'git add .')).toContain('git commit');
    expect(after(CHALLENGES.branch.world(), 'git switch feature-qest')).toContain('git switch -c');
    expect(after(CHALLENGES.rescue.world(), 'git revert HEAD~1')).toContain('git stash');
    expect(after(TASKS['push-refused'].world(), 'git push')).toContain('git pull --rebase');
    expect(after(TASKS.log.world(), 'git switch --detach HEAD~1')).toContain('git switch main');
  });
});
