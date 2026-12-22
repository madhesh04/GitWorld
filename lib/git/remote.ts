import { mergeTrees } from './diff';
import { line } from './output';
import { hashId, headBranch, isAncestor, mergeBase, resolve, short } from './repo';
import { done, fail, hint, unknownFlag, wordsOf, type Cmd } from './step';
import type { Commit, Files, Line, Remote, Repo } from './types';

export const newRemote = (url: string, branches: Record<string, string> = {}): Remote => ({ url, branches, server: { ...branches }, hidden: {}, pulls: [] });

/** The repository as the server sees it: every commit it has, fetched or not. */
const serverView = (repo: Repo): Repo => ({ ...repo, commits: { ...repo.commits, ...repo.origin!.hidden } });

export const remote: Cmd = (repo, args) => {
  const [verb, name, url] = wordsOf(args);
  if (!verb) return done(repo, ...(repo.origin ? (args.includes('-v') ? [line(`origin  ${repo.origin.url} (fetch)`), line(`origin  ${repo.origin.url} (push)`)] : [line('origin')]) : []));
  if (verb === 'add') {
    if (name && name !== 'origin') return fail(repo, "this terminal supports one remote, named 'origin'");
    if (!name || !url) return fail(repo, 'usage: git remote add origin <url>');
    if (repo.origin) return fail(repo, 'error: remote origin already exists.');
    return done({ ...repo, origin: newRemote(url) });
  }
  if ((verb === 'remove' || verb === 'rm') && name) return repo.origin && name === 'origin' ? done({ ...repo, origin: null }) : fail(repo, `error: No such remote: '${name}'`);
  return fail(repo, `error: unknown subcommand: ${verb}`);
};

export const push: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'push', args, ['-u', '--set-upstream', '-f', '--force', '--force-with-lease', '-d', '--delete']);
  if (bad) return bad;
  const o = repo.origin;
  if (!o) return fail(repo, 'fatal: No configured push destination.', hint('connect one with "git remote add origin <url>"'));
  const [name, ref] = wordsOf(args);
  if (name && name !== 'origin') return fail(repo, `fatal: '${name}' does not appear to be a git repository`);
  const to = line(`To ${o.url}`);
  const branch = ref ?? headBranch(repo);

  if (args.includes('-d') || args.includes('--delete')) {
    if (!ref) return fail(repo, "fatal: --delete doesn't make sense without any refs");
    if (!o.server[ref]) return fail(repo, `error: unable to delete '${ref}': remote ref does not exist`);
    if (ref === 'main') return fail(repo, to, ' ! [remote rejected] main (refusing to delete the default branch)');
    const { [ref]: _s, ...server } = o.server, { [ref]: _t, ...branches } = o.branches;
    return done({ ...repo, origin: { ...o, server, branches } }, to, line(` - [deleted]         ${ref}`));
  }

  const id = branch && Object.hasOwn(repo.branches, branch) ? repo.branches[branch] : undefined;
  if (!branch || !id) return fail(repo, `error: src refspec ${branch ?? 'HEAD'} does not match any`);
  const there = o.server[branch], seen = o.branches[branch];
  if (!there && !name && !args.includes('-u') && !args.includes('--set-upstream')) return fail(repo, `fatal: The current branch ${branch} has no upstream branch.`, hint(`to push it, use: git push --set-upstream origin ${branch}`));
  const next: Repo = { ...repo, origin: { ...o, branches: { ...o.branches, [branch]: id }, server: { ...o.server, [branch]: id } } };
  if (there === id) return done(next, line('Everything up-to-date'));

  const known = !there || !!repo.commits[there];
  const ff = !there || (known && isAncestor(repo, there, id));
  const failed = `error: failed to push some refs to '${o.url}'`;
  if (!ff) {
    const lease = args.includes('--force-with-lease');
    if (lease && there !== seen) return fail(repo, to, ` ! [rejected]        ${branch} -> ${branch} (stale info)`, failed, hint('someone pushed since you last fetched. Look at their work with "git fetch" first'));
    if (!lease && !args.includes('--force') && !args.includes('-f')) return known
      ? fail(repo, to, ` ! [rejected]        ${branch} -> ${branch} (non-fast-forward)`, failed, hint('the remote has commits your branch does not contain'),
        hint('bring them in with "git pull", or, if you rewrote your own branch on purpose, use "git push --force-with-lease"'))
      : fail(repo, to, ` ! [rejected]        ${branch} -> ${branch} (fetch first)`, failed, hint('Updates were rejected because the remote contains work that you do not have locally.'), hint('get it with "git fetch" or "git pull", then push again'));
  }
  return done(next, to, line(!there ? ` * [new branch]      ${branch} -> ${branch}` : ` ${ff ? ' ' : '+'} ${short(there)}${ff ? '..' : '...'}${short(id)}  ${branch} -> ${branch}${ff ? '' : ' (forced update)'}`, ff ? 'good' : 'warn'),
    ...(args.includes('-u') || args.includes('--set-upstream') ? [line(`branch '${branch}' set up to track 'origin/${branch}'.`)] : []));
};

/** Brings unseen commits and branch positions over from the server. */
export const fetch: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'fetch', args, ['-p', '--prune', '--all']);
  if (bad) return bad;
  const o = repo.origin;
  if (!o) return fail(repo, 'fatal: No remote repository specified.', hint('connect one with "git remote add origin <url>"'));
  let seq = repo.seq;
  const commits = { ...repo.commits };
  for (const c of Object.values(o.hidden).sort((a, b) => a.seq - b.seq)) commits[c.id] = { ...c, seq: ++seq };
  const out: Line[] = [];
  const next: Repo = { ...repo, commits, seq };
  for (const [b, id] of Object.entries(o.server)) {
    const old = o.branches[b];
    if (old === id) continue;
    out.push(!old ? line(` * [new branch]      ${b} -> origin/${b}`, 'good')
      : isAncestor(next, old, id) ? line(`   ${short(old)}..${short(id)}  ${b} -> origin/${b}`, 'good') : line(` + ${short(old)}...${short(id)} ${b} -> origin/${b}  (forced update)`, 'warn'));
  }
  const gone = Object.keys(o.branches).filter(b => !o.server[b]);
  const prune = args.includes('-p') || args.includes('--prune');
  if (prune) out.push(...gone.map(b => line(` - [deleted]         (none) -> origin/${b}`)));
  const branches = { ...(prune ? {} : Object.fromEntries(gone.map(b => [b, o.branches[b]]))), ...o.server };
  return done({ ...next, origin: { ...o, branches, hidden: {} } }, ...(out.length ? [line(`From ${o.url}`), ...out] : []));
};

export const pull = (merge: Cmd, rebase: Cmd): Cmd => (repo, args) => {
  const bad = unknownFlag(repo, 'pull', args, ['--rebase', '--no-rebase', '--ff-only', '-r']);
  if (bad) return bad;
  if (repo.op) return fail(repo, `error: Pulling is not possible while a ${repo.op.kind} is unfinished.`);
  const here = headBranch(repo);
  const [, named] = wordsOf(args);
  const got = fetch(repo, []);
  if (!got.ok) return got;
  const b = named ?? here;
  if (!b || !got.repo.origin!.branches[b]) return { ...fail(got.repo, 'There is no tracking information for the current branch.', hint('name one: git pull origin main')) };
  const theirs = got.repo.origin!.branches[b], ours = resolve(got.repo, 'HEAD');
  const diverged = !!ours && !isAncestor(got.repo, theirs, ours) && !isAncestor(got.repo, ours, theirs);
  const wantsRebase = args.includes('--rebase') || args.includes('-r') || (repo.config['pull.rebase'] === 'true' && !args.includes('--no-rebase'));
  const then = diverged && !wantsRebase && !args.includes('--no-rebase') && repo.config['pull.rebase'] !== 'false'
    ? args.includes('--ff-only') ? fail(got.repo, 'fatal: Not possible to fast-forward, aborting.')
      : fail(got.repo, hint('You have divergent branches and need to specify how to reconcile them.'),
        hint('  git pull --no-rebase   # join them with a merge commit'), hint('  git pull --rebase      # replay your commits on top of theirs'), 'fatal: Need to specify how to reconcile divergent branches.')
    : wantsRebase && diverged ? rebase(got.repo, [`origin/${b}`]) : merge(got.repo, [`origin/${b}`, '-m', `Merge branch '${b}' of ${got.repo.origin!.url.replace(/\.git$/, '')}`]);
  // A refused pull still keeps what it fetched, as in Git.
  return { ...then, keep: true, out: [...got.out, ...then.out] };
};

// ─── What other people do on the server ──────────────────────────

/** A teammate's commit, pushed straight to the server. Invisible here until fetched. */
export function serverCommit(repo: Repo, branch: string, message: string, change: Files, base = branch): Repo {
  const o = repo.origin!;
  const all = serverView(repo).commits;
  const tip = o.server[branch] ?? o.server[base];
  return addToServer(repo, branch, { parents: tip ? [tip] : [], message, files: { ...(tip ? all[tip].files : {}), ...change } });
}

function addToServer(repo: Repo, branch: string, c: Pick<Commit, 'parents' | 'message' | 'files'>): Repo {
  const o = repo.origin!;
  const seq = repo.seq + 1 + Object.keys(o.hidden).length;
  const id = hashId(JSON.stringify(['server', c.parents, c.message, c.files, seq]));
  return { ...repo, origin: { ...o, server: { ...o.server, [branch]: id }, hidden: { ...o.hidden, [id]: { ...c, id, seq } } } };
}

export type PullResult = { ok: true; repo: Repo } | { ok: false; why: string };

export function openPull(repo: Repo, branch: string, title: string): PullResult {
  const o = repo.origin;
  if (!o?.server[branch]) return { ok: false, why: `Push ${branch} first: the server has not seen it.` };
  const view = serverView(repo);
  if (isAncestor(view, o.server[branch], o.server.main)) return { ok: false, why: `${branch} has nothing that main does not already have.` };
  if (o.pulls.some(p => p.branch === branch && !p.merged)) return { ok: false, why: 'This branch already has an open pull request.' };
  return { ok: true, repo: { ...repo, origin: { ...o, pulls: [...o.pulls, { n: o.pulls.length + 1, branch, title, merged: false }] } } };
}

/** Whether the server could merge a branch into main without a conflict. */
export function canMerge(repo: Repo, branch: string): boolean {
  const o = repo.origin!, view = serverView(repo);
  const a = o.server.main, b = o.server[branch];
  const base = b && mergeBase(view, a, b);
  return !!base && !mergeTrees(view.commits[base].files, view.commits[a].files, view.commits[b].files, 'main', branch).conflicts.length;
}

export function mergePull(repo: Repo, n: number): PullResult {
  const o = repo.origin!;
  const pr = o.pulls.find(p => p.n === n);
  if (!pr || pr.merged || !o.server[pr.branch]) return { ok: false, why: 'There is no open pull request to merge.' };
  if (!canMerge(repo, pr.branch)) return { ok: false, why: `${pr.branch} conflicts with main. Merge main into it, settle the conflict, and push again.` };
  const view = serverView(repo);
  const a = o.server.main, b = o.server[pr.branch];
  const files = mergeTrees(view.commits[mergeBase(view, a, b)!].files, view.commits[a].files, view.commits[b].files, 'main', pr.branch).files;
  const merged = addToServer(repo, 'main', { parents: [a, b], message: `Merge pull request #${n} from ${pr.branch}`, files });
  return { ok: true, repo: { ...merged, origin: { ...merged.origin!, pulls: o.pulls.map(p => (p.n === n ? { ...p, merged: true } : p)) } } };
}

export const serverFiles = (repo: Repo, branch: string): Files => {
  const id = repo.origin?.server[branch];
  return id ? serverView(repo).commits[id].files : {};
};
export const serverHistory = (repo: Repo, branch: string): Commit[] => {
  const view = serverView(repo), out: Commit[] = [];
  for (let id: string | undefined = repo.origin?.server[branch]; id; id = view.commits[id].parents[0]) out.push(view.commits[id]);
  return out;
};
