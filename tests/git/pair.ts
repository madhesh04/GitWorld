import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect } from 'vitest';
import { createWorld, currentFiles, currentRepo, exec, headBranch, headId, reachable, type Repo, type World } from '@/lib/git';

const root = mkdtempSync(join(tmpdir(), 'gitworld-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let n = 0;

/** Runs the same lines in the simulator and in a real repository, comparing after every one. */
export class Pair {
  dir = join(root, String(n++));
  world: World = createWorld();
  clock = 1_700_000_000;
  trail: string[] = [];

  constructor() { execFileSync('mkdir', ['-p', this.dir]); }

  sh(cmd: string) {
    this.clock += 60;
    const when = `${this.clock} +0000`;
    const r = spawnSync('bash', ['-c', cmd], {
      cwd: this.dir, encoding: 'utf8',
      env: {
        PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_EDITOR: 'true', LC_ALL: 'C', NODE_ENV: 'test',
        GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t',
        GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when, GIT_CONFIG_COUNT: '2',
        GIT_CONFIG_KEY_0: 'init.defaultBranch', GIT_CONFIG_VALUE_0: 'main', GIT_CONFIG_KEY_1: 'advice.statusHints', GIT_CONFIG_VALUE_1: 'true',
      },
    });
    return { ok: r.status === 0, text: (r.stdout + r.stderr).trimEnd() };
  }

  run(...lines: string[]) {
    for (const l of lines) {
      this.trail.push(l);
      const real = this.sh(l);
      const sim = exec(this.world, l);
      this.world = sim.world;
      const conflicted = /CONFLICT/.test(real.text);
      const why = `after:\n  ${this.trail.join('\n  ')}\nreal git said:\n${real.text}\nsimulator said:\n${sim.out.map(o => o.text).join('\n')}`;
      expect(sim.ok, why).toBe(real.ok || conflicted);
      expect(this.simState(), why).toEqual(this.realState());
    }
    return this;
  }

  disk(dir = this.dir, prefix = ''): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of readdirSync(dir)) {
      if (f === '.git') continue;
      const p = join(dir, f);
      if (statSync(p).isDirectory()) Object.assign(out, this.disk(p, `${prefix}${f}/`));
      else out[prefix + f] = anon(readFileSync(p, 'utf8'));
    }
    return out;
  }

  realState() {
    const files = this.disk();
    if (!existsSync(join(this.dir, '.git'))) return { files };
    const g = (c: string) => this.sh(c).text;
    const refs = Object.fromEntries(g('git for-each-ref --format="%(refname:short)|%(contents:subject)" refs/heads').split('\n').filter(Boolean).map(l => l.split('|')));
    const commits = g('git log --all HEAD --format="%H|%P|%s|%T" 2>/dev/null || true').split('\n').filter(l => l.includes('|')).map(l => l.split('|'));
    const subj = Object.fromEntries(commits.map(c => [c[0], c[2]]));
    return {
      files, refs,
      head: g('git symbolic-ref -q --short HEAD || echo detached'),
      commits: commits.map(([, p, s]) => `${s} <- ${p.split(' ').filter(Boolean).map(x => subj[x]).join(' + ')}`).sort(),
      staged: g('git diff --cached --name-status --no-renames --diff-filter=AMD').split('\n').filter(Boolean).map(l => l.replace('\t', ' ')).sort(),
      status: rebasing(this.dir) ? 'rebasing' : status(g('git -c status.renames=false status')),
    };
  }

  simState() {
    const files = Object.fromEntries(Object.entries(currentFiles(this.world)).map(([k, v]) => [k, anon(v)]));
    const r = currentRepo(this.world);
    if (!r) return { files };
    const ids = new Set([headId(r), ...Object.values(r.branches)].flatMap(x => [...reachable(r, x)]));
    const s = (id: string) => r.commits[id].message;
    return {
      files,
      refs: Object.fromEntries(Object.entries(r.branches).map(([b, id]) => [b, s(id)])),
      head: headBranch(r) ?? 'detached',
      commits: [...ids].map(id => `${s(id)} <- ${r.commits[id].parents.map(s).join(' + ')}`).sort(),
      staged: this.sim('git status -s').filter(l => /^[AMD]/.test(l)).map(l => `${l[0]} ${l.slice(3)}`).sort(),
      status: r.op?.kind === 'rebase' ? 'rebasing' : status(this.sim('git status').join('\n')),
    };
  }

  sim(l: string) { return exec(this.world, l).out.map(o => o.text); }
  get repo(): Repo { return currentRepo(this.world)!; }
}

const anon = (t: string) => t.replace(/^(>{7}) [0-9a-f]{7}/gm, '$1 ID');
const status = (t: string) => t.replace(/\t/g, '        ').replace(/\b[0-9a-f]{7}\b/g, 'ID').trimEnd();
const rebasing = (d: string) => existsSync(join(d, '.git/rebase-merge')) || existsSync(join(d, '.git/rebase-apply'));
