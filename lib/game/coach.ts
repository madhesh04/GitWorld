import { changedPaths, currentRepo, hasMarkers, headBranch, headFiles, headId, untracked, type World } from '@/lib/git';

/** Reads the repository and says what is standing in the way. Null when nothing stands out. */
export function advise(w: World, lastLine = ''): string | null {
  const r = currentRepo(w);
  if (!r) return /^git\s+(?!init|clone|help|config)/.test(lastLine)
    ? 'This folder is not a repository yet, so Git has nothing to work with. `git init` starts one here, or `cd` takes you into one.' : null;

  if (r.op) {
    const left = r.op.conflicts;
    const k = r.op.kind;
    const marked = left.length ? left : Object.keys(r.index).filter(p => hasMarkers(r.index[p]));
    if (left.length) return hasMarkers(r.work[left[0]] ?? '')
      ? `You are in the middle of a ${k}. Open \`${left[0]}\` with \`edit ${left[0]}\`, decide what it should say, and remove the marker lines. Then \`git add ${left[0]}\`.`
      : `\`${left[0]}\` looks settled. Tell Git so with \`git add ${left[0]}\`.`;
    if (marked.length) return `\`${marked[0]}\` still has conflict markers in it. Fix it and \`git add\` it again before you go on.`;
    return k === 'merge' ? 'Every conflict is settled. `git commit` finishes the merge.' : `Every conflict is settled. \`git ${k} --continue\` carries on.`;
  }
  if (r.head.type === 'detached') return 'You are standing on a commit, not on a branch, so new commits here belong to nobody. `git switch -c <name>` keeps them, and `git switch main` takes you back.';

  const at = headId(r);
  const staged = changedPaths(headFiles(r), r.index);
  const edited = changedPaths(r.index, r.work).filter(p => r.index[p] !== undefined);
  const fresh = untracked(r);
  if (/^git\s+commit/.test(lastLine)) {
    if (staged.length && !/-m|--amend/.test(lastLine)) return 'A commit needs a message here: `git commit -m "what changed"`.';
    if (!staged.length && (edited.length || fresh.length)) return `Nothing is staged, so there is nothing to commit. Choose what goes in with \`git add ${edited[0] ?? fresh[0]}\`.`;
  }
  if (/^git\s+(switch|checkout|merge|rebase|pull|cherry-pick|revert)/.test(lastLine) && (staged.length || edited.length))
    return `You have uncommitted changes in \`${edited[0] ?? staged[0]}\`. Commit them, or put them aside with \`git stash\`, then try again.`;
  if (/^git\s+push/.test(lastLine) && r.origin) return `The server has work that ${headBranch(r)} lacks. \`git fetch\` shows it. Join it with \`git pull --no-rebase\` or \`git pull --rebase\`, then push.`;
  if (!at) return staged.length ? 'Your files are staged and waiting. `git commit -m "..."` makes the first commit.' : 'This repository has no commits yet. Stage a file with `git add`, then commit it.';
  if (/^git\s+(switch|checkout|merge|rebase|branch)/.test(lastLine)) return `The branches here are: ${Object.keys(r.branches).map(b => `\`${b}\``).join(', ')}. Check the spelling, or create one with \`git switch -c <name>\`.`;
  if (staged.length) return `\`${staged[0]}\` is staged but not committed. You are on \`${headBranch(r)}\`.`;
  if (edited.length || fresh.length) return `\`${edited[0] ?? fresh[0]}\` has changes that are not staged. \`git status\` shows the full picture.`;
  return null;
}
