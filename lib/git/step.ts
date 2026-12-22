import type { TreeMerge } from './diff';
import { line } from './output';
import { changedPaths, headFiles } from './repo';
import type { Files, Line, Plan, Repo } from './types';

/** Internal step result: a new repo, or a refusal that changes nothing. */
export interface Step { repo: Repo; out: Line[]; ok: boolean; plan?: Plan; /** Keep the new state even though the command failed. */ keep?: boolean }
export const done = (repo: Repo, ...out: Line[]): Step => ({ repo, out, ok: true });
export const fail = (repo: Repo, ...out: (string | Line)[]): Step => ({
  repo, ok: false, out: out.map(o => (typeof o === 'string' ? line(o, 'bad') : o)),
});
export const hint = (t: string) => line(`hint: ${t}`, 'hint');

export const flagsOf = (args: string[]) => args.filter(a => a.startsWith('-') && a !== '-' && a !== '--');
export const wordsOf = (args: string[]) => args.filter(a => !a.startsWith('-') || a === '-');

export function unknownFlag(repo: Repo, cmd: string, args: string[], allowed: string[]): Step | null {
  const bad = flagsOf(args).find(f => !allowed.includes(f));
  return bad ? fail(repo, `git ${cmd}: the option '${bad}' isn't supported in this terminal`) : null;
}

export const validBranch = (n: string) => /^[A-Za-z0-9_][\w./-]*$/.test(n) && !/\.\.|\/\/|\/$|\.lock$|\.$/.test(n) && n !== 'HEAD';

// ─── Moving between commits ──────────────────────────────────────

/** Paths whose uncommitted changes a move to `target` would destroy. */
export function blockers(repo: Repo, target: Files) {
  const head = headFiles(repo);
  const local: string[] = [], fresh: string[] = [];
  for (const p of changedPaths(head, target)) {
    if (repo.index[p] === target[p] && repo.work[p] === target[p]) continue;
    if (repo.index[p] === undefined && head[p] === undefined) {
      if (repo.work[p] !== undefined) fresh.push(p);
    } else if (repo.index[p] !== head[p] || repo.work[p] !== repo.index[p]) local.push(p);
  }
  return { local, fresh };
}

export function refuse(repo: Repo, b: { local: string[]; fresh: string[] }, verb: 'checkout' | 'merge' | 'cherry-pick' | 'revert'): Step | null {
  const next = verb === 'checkout' ? 'switch branches' : verb;
  const pad = '        ';
  if (b.local.length) return fail(repo, `error: Your local changes to the following files would be overwritten by ${verb}:`,
    ...b.local.map(p => line(pad + p, 'bad')), `Please commit your changes or stash them before you ${next}.`, 'Aborting');
  if (b.fresh.length) return fail(repo, `error: The following untracked working tree files would be overwritten by ${verb}:`,
    ...b.fresh.map(p => line(pad + p, 'bad')), `Please move or remove them before you ${next}.`, 'Aborting');
  return null;
}

/** Applies the difference between HEAD and `target`, carrying unrelated local changes along. */
export function carry(repo: Repo, target: Files): Repo {
  const index = { ...repo.index }, work = { ...repo.work };
  for (const p of changedPaths(headFiles(repo), target)) {
    if (target[p] === undefined) { delete index[p]; delete work[p]; } else index[p] = work[p] = target[p];
  }
  return { ...repo, index, work };
}

export const conflictLine = (c: { path: string; kind: string }, ours: string, theirs: string) =>
  c.kind === 'both-modified' ? line(`CONFLICT (content): Merge conflict in ${c.path}`, 'bad')
    : c.kind === 'both-added' ? line(`CONFLICT (add/add): Merge conflict in ${c.path}`, 'bad')
      : c.kind === 'deleted-by-us' ? line(`CONFLICT (modify/delete): ${c.path} deleted in ${ours} and modified in ${theirs}.`, 'bad')
        : line(`CONFLICT (modify/delete): ${c.path} deleted in ${theirs} and modified in ${ours}.`, 'bad');

/** Resets files to HEAD, keeping untracked ones. */
export function discard(repo: Repo): Repo {
  const files = headFiles(repo);
  const work = { ...repo.work };
  for (const p of Object.keys(work)) if (repo.index[p] !== undefined) delete work[p];
  return { ...repo, index: files, work: { ...work, ...files } };
}

export function messageFrom(args: string[]): { messages: string[]; rest: string[]; missing: boolean } {
  const messages: string[] = [], rest: string[] = [];
  let missing = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-m' || a === '--message' || a === '-am') {
      if (a === '-am') rest.push('-a');
      if (args[i + 1] === undefined) missing = true; else messages.push(args[++i]);
    } else if (a.startsWith('--message=')) messages.push(a.slice(10));
    else rest.push(a);
  }
  return { messages, rest, missing };
}

export type Cmd = (repo: Repo, args: string[]) => Step;

/** Expands `.` and folder names against known paths. */
export function match(paths: string[], spec: string): string[] {
  const s = spec.replace(/^\.\//, '').replace(/\/$/, '');
  if (s === '.' || s === '*' || s === '') return paths;
  return paths.filter(p => p === s || p.startsWith(s + '/'));
}


/** The merged tree in the work folder, with conflicted paths left at our version in the index. */
export function withConflicts(repo: Repo, m: TreeMerge, ours: Files): Repo {
  const next = carry(repo, m.files);
  const index = { ...next.index };
  for (const c of m.conflicts) if (ours[c.path] === undefined) delete index[c.path]; else index[c.path] = ours[c.path];
  return { ...next, index };
}

