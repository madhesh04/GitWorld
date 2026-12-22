import type { Commit, Files, Repo, ReflogEntry, World } from './types';

export function emptyRepo(work: Files = {}): Repo {
  return {
    commits: {}, branches: {}, head: { type: 'branch', name: 'main' },
    index: {}, work, op: null, stash: [], tags: {}, config: {}, origin: null, reflog: [], seq: 0,
  };
}

/** Deterministic 40-character id, so tests and replays are stable. */
export function hashId(input: string): string {
  let out = '';
  for (let n = 0; n < 5; n++) {
    let h = 0x811c9dc5 ^ (n * 0x9e3779b1);
    for (let i = 0; i < input.length; i++) h = Math.imul(h ^ input.charCodeAt(i), 0x01000193);
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

export const short = (id: string) => id.slice(0, 7);

export function headId(repo: Repo): string | null {
  return repo.head.type === 'detached' ? repo.head.id : repo.branches[repo.head.name] ?? null;
}

export const headBranch = (repo: Repo) => (repo.head.type === 'branch' ? repo.head.name : null);

export function headFiles(repo: Repo): Files {
  const id = headId(repo);
  return id ? repo.commits[id].files : {};
}

export function log(repo: Repo, action: ReflogEntry['action'], id: string, note?: string): ReflogEntry[] {
  return [...repo.reflog, { branch: headBranch(repo), action, id, note }];
}

/** Points the current branch, or a detached HEAD, at a commit. */
export function moveHead(repo: Repo, id: string): Repo {
  return repo.head.type === 'branch'
    ? { ...repo, branches: { ...repo.branches, [repo.head.name]: id } }
    : { ...repo, head: { type: 'detached', id } };
}

export function addCommit(
  repo: Repo,
  c: { parents: string[]; message: string; files: Files; from?: string },
  action: ReflogEntry['action'] = 'commit',
): { repo: Repo; commit: Commit } {
  const seq = repo.seq + 1;
  const id = hashId(JSON.stringify([c.parents, c.message, c.files, seq]));
  const commit: Commit = { ...c, id, seq };
  const next = moveHead({ ...repo, commits: { ...repo.commits, [id]: commit }, seq }, id);
  return { repo: { ...next, reflog: log(next, action, id) }, commit };
}

export function reachable(repo: Repo, id: string | null | undefined): Set<string> {
  const seen = new Set<string>();
  const stack = id ? [id] : [];
  while (stack.length) {
    const x = stack.pop()!;
    if (seen.has(x) || !repo.commits[x]) continue;
    seen.add(x);
    stack.push(...repo.commits[x].parents);
  }
  return seen;
}

export const isAncestor = (repo: Repo, ancestor: string, of: string) => reachable(repo, of).has(ancestor);

export function mergeBase(repo: Repo, a: string, b: string): string | null {
  const inA = reachable(repo, a);
  const common = [...reachable(repo, b)].filter(x => inA.has(x));
  common.sort((x, y) => repo.commits[y].seq - repo.commits[x].seq);
  return common[0] ?? null;
}

/** Commits reachable from `id`, newest first. */
export function history(repo: Repo, id: string | null | undefined): Commit[] {
  return [...reachable(repo, id)].map(x => repo.commits[x]).sort((a, b) => b.seq - a.seq);
}

export function resolve(repo: Repo, ref: string): string | null {
  const m = ref.match(/^(.+?)((?:~\d*|\^)*)$/);
  if (!m) return null;
  const [, name, suffix] = m;
  let id: string | null = null;
  if (name === 'HEAD' || name === '@') id = headId(repo);
  else if (Object.hasOwn(repo.branches, name)) id = repo.branches[name];
  else if (Object.hasOwn(repo.tags, name)) id = repo.tags[name];
  else if (/^HEAD@\{\d+\}$/.test(name)) id = repo.reflog.at(-1 - Number(name.slice(6, -1)))?.id ?? null;
  else if (name.startsWith('origin/')) id = repo.origin?.branches[name.slice(7)] ?? null;
  else if (/^[0-9a-f]{4,40}$/.test(name)) {
    const hits = Object.keys(repo.commits).filter(x => x.startsWith(name));
    id = hits.length === 1 ? hits[0] : null;
  }
  for (const [, tilde] of suffix.matchAll(/~(\d*)|\^/g)) {
    let n = tilde === undefined || tilde === '' ? 1 : Number(tilde);
    while (n-- > 0 && id) id = repo.commits[id].parents[0] ?? null;
  }
  return id;
}

export const changedPaths = (a: Files, b: Files) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(p => a[p] !== b[p]).sort();

export const untracked = (repo: Repo) =>
  Object.keys(repo.work).filter(p => repo.index[p] === undefined && !isConflicted(repo, p)).sort();

export const isConflicted = (repo: Repo, path: string) => !!repo.op?.conflicts.includes(path);

export const isClean = (repo: Repo) =>
  !repo.op && !changedPaths(headFiles(repo), repo.index).length && !changedPaths(repo.index, repo.work).length;

export const hasTrackedChanges = (repo: Repo) =>
  changedPaths(headFiles(repo), repo.index).length > 0 ||
  changedPaths(repo.index, repo.work).some(p => repo.index[p] !== undefined);

export const currentFolder = (w: World) => w.folders[w.cwd];
export const currentRepo = (w: World): Repo | null => currentFolder(w)?.repo ?? null;
export const currentFiles = (w: World): Files => currentRepo(w)?.work ?? currentFolder(w)?.files ?? {};

export function setRepo(w: World, repo: Repo): World {
  return { ...w, folders: { ...w.folders, [w.cwd]: { ...w.folders[w.cwd], repo } } };
}

export function writeFiles(w: World, files: Files): World {
  const f = currentFolder(w);
  return { ...w, folders: { ...w.folders, [w.cwd]: f.repo ? { ...f, repo: { ...f.repo, work: files } } : { ...f, files } } };
}

export const writeFile = (w: World, path: string, text: string): World =>
  writeFiles(w, { ...currentFiles(w), [path]: text });
