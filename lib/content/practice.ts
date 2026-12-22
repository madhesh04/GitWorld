import { createWorld, headBranch, isAncestor, isClean, serverHistory, type Files, type World } from '@/lib/git';
import { goal, holds, linear, past, repo, tip, type Goal } from '@/lib/game/challenges';
import { playAll, type Move } from '@/lib/game/steps';

/** A small job in the simulator. Doing it is what finishes a lesson, and it returns later as practice. */
export interface Task {
  prompt: string;
  world: () => World;
  goals: Goal[];
  /** Worked answer, shown one move at a time on request. */
  solution: Move[];
}
export interface Check { q: string; options: string[]; answer: number; why: string }

const project = (files: Files, setup: (string | Files)[] = []) => () => createWorld(files, ['git init', 'git add .', 'git commit -m "start"', ...setup]);
const cloned = (...moves: Move[]) => () => playAll(createWorld(), [{ run: 'git clone https://github.com/gitworld/harbor.git' }, { run: 'cd harbor' }, ...moves]);
const inClone = (label: string, met: Goal['met']): Goal => ({ label, met });
const clone = (w: World) => repo(w, '~/project/harbor');
const run = (...lines: string[]): Move[] => lines.map(l => ({ run: l }));
const forked = ['git switch -c feature', { 'torch.txt': 'lit\n' }, 'git add .', 'git commit -m "light a torch"', 'git switch main'];

export const TASKS: Record<string, Task> = {
  'git-init': {
    prompt: 'This folder holds a story nobody is keeping track of. Make it a repository.',
    world: () => createWorld({ 'story.txt': 'Once upon a time\n' }),
    goals: [goal('The folder is a repository', () => true)],
    solution: run('git init'),
  },
  'git-clone': {
    prompt: 'Clone `https://github.com/gitworld/harbor.git`, then step into the folder it creates.',
    world: () => createWorld(),
    goals: [
      { label: 'The repository is cloned', met: w => Object.values(w.folders).some(f => !!f.repo?.origin) },
      { label: 'You are inside it', met: w => !!w.folders[w.cwd]?.repo?.origin },
    ],
    solution: run('git clone https://github.com/gitworld/harbor.git', 'cd harbor'),
  },
  'git-status': {
    prompt: 'Something in this folder has never been saved by Git. Find out what it is, then delete it with `rm <file>`.',
    world: project({ 'map.txt': 'north\n' }, [{ 'rat.txt': 'squeak\n' }]),
    goals: [
      { label: 'You looked at the status', met: (_, ran) => ran.includes('status') },
      goal('The untracked file is gone, and only that one', r => r.work['rat.txt'] === undefined && r.work['map.txt'] !== undefined && isClean(r)),
    ],
    solution: run('git status', 'rm rat.txt'),
  },
  'git-add': {
    prompt: 'Stage `bread.txt` and `water.txt` for the journey. Leave `anvil.txt` unstaged: it is far too heavy.',
    world: project({ 'bag.txt': 'open\n' }, [{ 'bread.txt': 'fresh\n', 'water.txt': 'cold\n', 'anvil.txt': 'heavy\n' }]),
    goals: [
      goal('bread.txt and water.txt are staged', r => r.index['bread.txt'] !== undefined && r.index['water.txt'] !== undefined),
      goal('anvil.txt is not', r => r.index['anvil.txt'] === undefined && r.index['bread.txt'] !== undefined),
    ],
    solution: run('git add bread.txt water.txt'),
  },
  'git-diff': {
    prompt: 'Two files changed, and one of the changes is a mistake: somebody halved the bridge. Look at the changes, then undo that file with `git restore <file>`.',
    world: project({ 'bridge.txt': 'length: 40\n', 'river.txt': 'width: 30\n' }, [{ 'bridge.txt': 'length: 20\n', 'river.txt': 'width: 30\ndepth: 4\n' }]),
    goals: [
      { label: 'You looked at the changes', met: (_, ran) => ran.includes('diff') },
      goal('The bridge is whole again', r => r.work['bridge.txt'] === 'length: 40\n'),
      goal('The river keeps its change', r => r.work['river.txt'].includes('depth')),
    ],
    solution: run('git diff', 'git restore bridge.txt'),
  },
  'git-commit': {
    prompt: 'Commit `sail.txt` with a message that says what it is for.',
    world: project({ 'hull.txt': 'oak\n' }, [{ 'sail.txt': 'canvas\n' }]),
    goals: [
      goal('sail.txt is committed', r => tip(r, 'main')?.files['sail.txt'] !== undefined),
      goal('The message is more than one word', r => tip(r, 'main')?.files['sail.txt'] !== undefined && tip(r, 'main')!.message.trim().includes(' ')),
    ],
    solution: run('git add sail.txt', 'git commit -m "feat: add a sail"'),
  },
  amend: {
    prompt: 'The last commit says "ad flag". Correct it to "add flag", without adding a second commit.',
    world: project({ 'mast.txt': 'tall\n' }, [{ 'flag.txt': 'red\n' }, 'git add .', 'git commit -m "ad flag"']),
    goals: [
      goal('The message reads "add flag"', r => tip(r, 'main')?.message === 'add flag'),
      goal('There are still two commits', r => past(r, 'main').length === 2 && tip(r, 'main')?.message !== 'ad flag'),
    ],
    solution: run('git commit --amend -m "add flag"'),
  },
  log: {
    prompt: 'One commit in this history added a secret door. Find it with `git log`, then go back to that moment with `git switch --detach <id>`.',
    world: project({ 'wall.txt': 'stone\n' }, [{ 'window.txt': 'glass\n' }, 'git add .', 'git commit -m "add a window"', { 'door.txt': 'hidden\n' }, 'git add .', 'git commit -m "add a secret door"', { 'roof.txt': 'slate\n' }, 'git add .', 'git commit -m "add a roof"']),
    goals: [
      { label: 'You read the history', met: (_, ran) => ran.includes('log') },
      goal('You are standing at the secret door', r => r.head.type === 'detached' && r.commits[r.head.id].message === 'add a secret door'),
    ],
    solution: run('git log --oneline', 'git switch --detach HEAD~1'),
  },
  'branch-basics': {
    prompt: 'Create a branch called `idea` and move onto it. Commit `idea.txt` there. Watch `main` stay put.',
    world: project({ 'home.txt': 'warm\n' }, [{ 'idea.txt': 'flying boat\n' }]),
    goals: [
      goal('idea has a commit that main lacks', r => !!tip(r, 'idea') && tip(r, 'idea')!.id !== tip(r, 'main')?.id && tip(r, 'idea')!.files['idea.txt'] !== undefined),
      goal('main has not moved', r => tip(r, 'main')?.message === 'start' && !!tip(r, 'idea')),
    ],
    solution: run('git switch -c idea', 'git add idea.txt', 'git commit -m "sketch a flying boat"'),
  },
  'git-branch': {
    prompt: 'Tidy up: rename `tmp` to `lighthouse`, and delete `old-dock`, which is already merged.',
    world: project({ 'quay.txt': 'long\n' }, ['git branch tmp', 'git branch old-dock']),
    goals: [
      goal('lighthouse exists and tmp does not', r => !!tip(r, 'lighthouse') && !tip(r, 'tmp')),
      goal('old-dock is gone', r => !tip(r, 'old-dock')),
    ],
    solution: run('git branch -m tmp lighthouse', 'git branch -d old-dock'),
  },
  'git-checkout': {
    prompt: 'You will meet `checkout` in older guides. Use it to visit `feature`, then create and move to a new branch called `trial` from there.',
    world: project({ 'gate.txt': 'open\n' }, forked),
    goals: [
      goal('trial starts from feature', r => !!tip(r, 'trial') && tip(r, 'trial')!.files['torch.txt'] !== undefined),
      goal('You are on trial', r => headBranch(r) === 'trial'),
    ],
    solution: run('git checkout feature', 'git checkout -b trial'),
  },
  'git-switch': {
    prompt: 'Move to `feature`, then return to the branch you came from without typing its name.',
    world: project({ 'gate.txt': 'open\n' }, forked),
    goals: [
      goal('You went to feature', r => r.reflog.filter(e => e.action === 'checkout').some((e, i) => i >= 2 && e.branch === 'feature')),
      goal('You are back on main', r => headBranch(r) === 'main' && r.reflog.filter(e => e.action === 'checkout').length >= 4),
    ],
    solution: run('git switch feature', 'git switch -'),
  },
  'merge-basics': {
    prompt: '`feature` is finished, and `main` has not moved since. Bring `feature` into `main`.',
    world: project({ 'gate.txt': 'open\n' }, forked),
    goals: [goal('main contains the torch', r => holds(r, 'main', 'light a torch')), goal('You are on main', r => headBranch(r) === 'main' && holds(r, 'main', 'light a torch'))],
    solution: run('git merge feature'),
  },
  'git-merge': {
    prompt: 'You are standing on `feature`. Its work belongs in `main`. Get it there, then delete the branch.',
    world: project({ 'gate.txt': 'open\n' }, [...forked, { 'guard.txt': 'awake\n' }, 'git add .', 'git commit -m "post a guard"', 'git switch feature']),
    goals: [
      goal('main has the torch and the guard', r => holds(r, 'main', 'light a torch') && holds(r, 'main', 'post a guard')),
      goal('feature is deleted', r => !tip(r, 'feature') && holds(r, 'main', 'light a torch')),
    ],
    solution: run('git switch main', 'git merge feature', 'git branch -d feature'),
  },
  'merge-conflicts': {
    prompt: 'Merge `feature` into `main`. Both changed the price in `menu.txt`. Choose one, finish the merge, and leave no markers behind.',
    world: project({ 'menu.txt': 'Soup: 3\n' }, ['git switch -c feature', { 'menu.txt': 'Soup: 5\n' }, 'git commit -am "raise the price"', 'git switch main', { 'menu.txt': 'Soup: 4\n' }, 'git commit -am "raise the price a little"']),
    goals: [
      goal('Both histories are in main', r => holds(r, 'main', 'raise the price') && holds(r, 'main', 'raise the price a little')),
      goal('menu.txt has one price and no markers', r => holds(r, 'main', 'raise the price') && /^Soup: \d+\n$/.test(tip(r, 'main')!.files['menu.txt'])),
    ],
    solution: [{ run: 'git merge feature' }, { write: { 'menu.txt': 'Soup: 5\n' }, run: 'git add menu.txt' }, { run: 'git commit' }],
  },
  'abort-merge': {
    prompt: 'You are stuck in a merge you do not want today. Back out so that nothing is half done.',
    world: project({ 'menu.txt': 'Soup: 3\n' }, ['git switch -c feature', { 'menu.txt': 'Soup: 5\n' }, 'git commit -am "raise the price"', 'git switch main', { 'menu.txt': 'Soup: 4\n' }, 'git commit -am "raise the price a little"', 'git merge feature']),
    goals: [goal('No merge is in progress', r => !r.op), goal('main is exactly as it was', r => isClean(r) && tip(r, 'main')?.message === 'raise the price a little')],
    solution: run('git merge --abort'),
  },
  'rebase-basics': {
    prompt: 'You are on `feature`, and `main` has moved on. Replay `feature` on top of it.',
    world: project({ 'gate.txt': 'open\n' }, [...forked, { 'guard.txt': 'awake\n' }, 'git add .', 'git commit -m "post a guard"', 'git switch feature']),
    goals: [goal('feature sits on top of main', r => isAncestor(r, r.branches.main, r.branches.feature) && holds(r, 'feature', 'post a guard')), goal('The line is straight', r => linear(r, 'feature') && holds(r, 'feature', 'post a guard'))],
    solution: run('git rebase main'),
  },
  'git-rebase': {
    prompt: 'Rebase `feature` onto `main`, then move `main` forward to include it. Finish with one straight line and no merge commit.',
    world: project({ 'gate.txt': 'open\n' }, [...forked, { 'guard.txt': 'awake\n' }, 'git add .', 'git commit -m "post a guard"']),
    goals: [goal('main has the torch and the guard', r => holds(r, 'main', 'light a torch') && holds(r, 'main', 'post a guard')), goal('There is no merge commit', r => linear(r, 'main') && holds(r, 'main', 'light a torch'))],
    solution: run('git switch feature', 'git rebase main', 'git switch main', 'git merge feature'),
  },
  'interactive-rebase': {
    prompt: 'Your last three commits are untidy. Run `git rebase -i HEAD~3` and fold "fix typo" into "write the sign", so that two commits remain on top of "start".',
    world: project({ 'path.txt': 'gravel\n' }, [{ 'sign.txt': 'Beware of teh dog\n' }, 'git add .', 'git commit -m "write the sign"', { 'sign.txt': 'Beware of the dog\n' }, 'git commit -am "fix typo"', { 'dog.txt': 'asleep\n' }, 'git add .', 'git commit -m "add the dog"']),
    goals: [
      goal('Three commits in all', r => past(r, 'main').length === 3 && !r.op),
      goal('No commit is only a typo fix', r => past(r, 'main').every(c => !c.message.startsWith('fix typo')) && !r.op),
      goal('The sign reads correctly', r => tip(r, 'main')?.files['sign.txt'] === 'Beware of the dog\n' && past(r, 'main').length === 3),
    ],
    solution: [{ run: 'git rebase -i HEAD~3', plan: ['pick', 'fixup', 'pick'] }],
  },
  'force-push': {
    prompt: 'You amended a commit after pushing it, so an ordinary push is refused. Nobody else uses this branch. Update the server safely.',
    world: cloned({ write: { 'buoy.txt': 'rde\n' }, run: 'git add . && git commit -m "add a buoy" && git push' }, { write: { 'buoy.txt': 'red\n' }, run: 'git commit -a --amend --no-edit' }),
    goals: [inClone('The server has your corrected commit', w => { const r = clone(w); return !!r && r.origin?.server.main === r.branches.main && tip(r, 'main')?.files['buoy.txt'] === 'red\n'; })],
    solution: run('git push --force-with-lease'),
  },
  'git-fetch': {
    prompt: 'A teammate pushed something this morning. Find out what it was without changing any of your files or branches.',
    world: cloned({ mate: { branch: 'main', message: 'paint the crane', files: { 'crane.txt': 'yellow\n' } } }),
    goals: [
      inClone('You can see their commit', w => { const r = clone(w); return !!r && Object.values(r.commits).some(c => c.message === 'paint the crane'); }),
      inClone('Your main has not moved', w => { const r = clone(w); return !!r && Object.values(r.commits).some(c => c.message === 'paint the crane') && !holds(r, 'main', 'paint the crane'); }),
    ],
    solution: run('git fetch'),
  },
  'git-pull': {
    prompt: 'You and a teammate both committed. Bring their commit in and keep the history a straight line.',
    world: cloned({ write: { 'rope.txt': 'thick\n' }, run: 'git add . && git commit -m "coil the rope"' }, { mate: { branch: 'main', message: 'paint the crane', files: { 'crane.txt': 'yellow\n' } } }),
    goals: [
      inClone('main has both commits', w => { const r = clone(w); return !!r && holds(r, 'main', 'paint the crane') && holds(r, 'main', 'coil the rope'); }),
      inClone('There is no merge commit', w => { const r = clone(w); return !!r && holds(r, 'main', 'paint the crane') && linear(r, 'main'); }),
    ],
    solution: run('git pull --rebase'),
  },
  'push-refused': {
    prompt: 'Your push will be refused, because a teammate got there first. Get your commit onto the server without losing theirs.',
    world: cloned({ write: { 'rope.txt': 'thick\n' }, run: 'git add . && git commit -m "coil the rope"' }, { mate: { branch: 'main', message: 'paint the crane', files: { 'crane.txt': 'yellow\n' } } }),
    goals: [
      inClone('The server has your commit', w => { const r = clone(w); return !!r && r.origin?.server.main === r.branches.main && holds(r, 'main', 'coil the rope'); }),
      inClone("Your teammate's commit is still there", w => { const r = clone(w); return !!r && r.origin?.server.main === r.branches.main && holds(r, 'main', 'paint the crane'); }),
    ],
    solution: run('git push', 'git pull --rebase', 'git push'),
  },
  'pull-requests': {
    prompt: 'Get a branch ready for review. Create `fix-ladder`, commit a change to `ladder.txt` there, and push the branch. You will open the pull request itself in the challenge.',
    world: cloned(),
    goals: [
      inClone('fix-ladder is on the server', w => !!clone(w)?.origin?.server['fix-ladder']),
      inClone('It carries one new commit', w => { const r = clone(w); return !!r?.origin?.server['fix-ladder'] && serverHistory(r, 'fix-ladder')[0].files['ladder.txt'] !== undefined; }),
      inClone('main on the server is untouched', w => { const r = clone(w); return !!r?.origin?.server['fix-ladder'] && serverHistory(r, 'main')[0].files['ladder.txt'] === undefined; }),
    ],
    solution: run('git switch -c fix-ladder', 'echo "eight rungs" > ladder.txt', 'git add ladder.txt', 'git commit -m "fix: replace the ladder"', 'git push -u origin fix-ladder'),
  },
  'git-stash': {
    prompt: 'You are halfway through `poem.txt` when someone needs a fix on the branch `urgent`. Put the poem aside, go to `urgent`, come back, and pick the poem up where you left it.',
    world: project({ 'poem.txt': 'The sea\n' }, ['git switch -c urgent', { 'poem.txt': 'The lake\n' }, 'git commit -am "different poem"', 'git switch main', { 'poem.txt': 'The sea is wide\n' }]),
    goals: [
      goal('You visited urgent', r => r.reflog.filter(e => e.action === 'checkout').length >= 4),
      goal('You are on main with your unfinished line back', r => headBranch(r) === 'main' && r.work['poem.txt'] === 'The sea is wide\n' && r.stash.length === 0 && r.reflog.filter(e => e.action === 'checkout').length >= 4),
    ],
    solution: run('git stash', 'git switch urgent', 'git switch main', 'git stash pop'),
  },
  'git-revert': {
    prompt: 'The commit "open the floodgates" was a mistake, and it is already shared. Undo it without removing anything from history.',
    world: project({ 'dam.txt': 'closed\n' }, [{ 'dam.txt': 'open\n' }, 'git commit -am "open the floodgates"', { 'boat.txt': 'afloat\n' }, 'git add .', 'git commit -m "launch a boat"']),
    goals: [
      goal('The dam is closed again', r => tip(r, 'main')?.files['dam.txt'] === 'closed\n' && tip(r, 'main')?.files['boat.txt'] !== undefined),
      goal('Every old commit is still there', r => holds(r, 'main', 'open the floodgates') && holds(r, 'main', 'launch a boat') && tip(r, 'main')!.files['dam.txt'] === 'closed\n'),
    ],
    solution: run('git log --oneline', 'git revert HEAD~1'),
  },
  'cherry-pick': {
    prompt: 'The branch `experiment` has two commits. Only "patch the hull" is ready. Copy that one onto `main` and leave the other behind.',
    world: project({ 'hull.txt': 'leaking\n' }, ['git switch -c experiment', { 'hull.txt': 'dry\n' }, 'git commit -am "patch the hull"', { 'wings.txt': 'maybe?\n' }, 'git add .', 'git commit -m "try wings"', 'git switch main']),
    goals: [
      goal('The hull is patched on main', r => tip(r, 'main')?.files['hull.txt'] === 'dry\n'),
      goal('The wings are not', r => tip(r, 'main')?.files['wings.txt'] === undefined && tip(r, 'main')?.files['hull.txt'] === 'dry\n'),
    ],
    solution: run('git log --oneline experiment', 'git cherry-pick experiment~1'),
  },
  'git-reflog': {
    prompt: 'A careless `git reset --hard` just threw away the commit "chart the reef". `git log` no longer shows it. Bring it back.',
    world: project({ 'chart.txt': 'blank\n' }, [{ 'chart.txt': 'reef at 40 paces\n' }, 'git commit -am "chart the reef"', 'git reset --hard HEAD~1']),
    goals: [goal('The commit is on a branch again', r => Object.keys(r.branches).some(b => holds(r, b, 'chart the reef')))],
    solution: run('git reflog', 'git reset --hard HEAD@{1}'),
  },
};

const ask = (q: string, options: string[], answer: number, why: string): Check => ({ q, options, answer, why });

export const CHECKS: Record<string, Check> = {
  'install-git': ask('Why does Git ask for your name and email?', ['To create a GitHub account', 'To record who made each commit', 'To send you updates'], 1, 'They are written into every commit you make. Git never contacts anyone with them.'),
  'what-is-git': ask('What does a commit store?', ['Only the lines that changed', 'A snapshot of the whole project', 'A copy of one file'], 1, 'Git shows you changes by comparing snapshots, but each commit describes the whole project.'),
  'git-init': ask('You delete the hidden .git folder. What is lost?', ['Your files', 'The history, but not your files', 'Nothing'], 1, 'Everything Git knows lives in .git. The files you see are ordinary files.'),
  'git-clone': ask('What do you get from git clone?', ['The latest files only', 'The files and the full history', 'A link to the online version'], 1, 'A clone is a complete repository. You can read its history with no connection at all.'),
  'github-setup': ask('You commit on your laptop, then it falls in the sea. Is the commit on GitHub?', ['Yes, committing sends it', 'Only if you had pushed', 'Only if the file was new'], 1, 'Commits stay on your machine until git push sends them.'),
  'git-status': ask('What does git status change?', ['Nothing', 'It stages modified files', 'It refreshes your files from the last commit'], 0, 'It only reports. It is always safe to run.'),
  'git-add': ask('You stage a file, then edit it again. What will the next commit contain?', ['The newest edit', 'The version you staged', 'Neither, because staging is cancelled'], 1, 'Staging copies the file as it is at that moment. Stage it again to include the later edit.'),
  'git-diff': ask('You staged everything, and git diff prints nothing. Why?', ['The changes were lost', 'git diff shows only unstaged changes', 'The changes were committed'], 1, 'Use git diff --staged to see what the next commit will contain.'),
  'commit-basics': ask('What links commits into a history?', ['Their dates', 'Each one records its parent', 'Their messages'], 1, 'Dates can be wrong or out of order. The parent link is what Git follows.'),
  'git-commit': ask('Which message will help most in six months?', ['update', 'fix: stop crash when the cart is empty', 'final version 2'], 1, 'It says what changed and when it mattered, so nobody has to open the code to find out.'),
  amend: ask('When is amending a bad idea?', ['When the message has a typo', 'When others already have the commit', 'When you forgot a file'], 1, 'Amending replaces the commit. Anyone who has the old one now has a different history from you.'),
  log: ask('In what order does git log list commits?', ['Oldest first', 'Newest first', 'Alphabetical'], 1, 'It starts where you are and walks back through the parents.'),
  'branch-basics': ask('What does creating a branch copy?', ['All the files', 'All the commits', 'Nothing: it adds a name for a commit'], 2, 'That is why branches are instant, even in enormous projects.'),
  'git-branch': ask('git branch -d refuses to delete a branch. What is it telling you?', ['The branch has commits you would lose', 'You do not own the branch', 'The branch is too old'], 0, 'Those commits are not merged anywhere. Merge them first, or use -D if you really mean it.'),
  'git-checkout': ask('What does the -b in git checkout -b do?', ['Goes back one commit', 'Creates the branch before moving to it', 'Backs up your files'], 1, 'The newer spelling is git switch -c.'),
  'git-switch': ask('Why was git switch added?', ['checkout is being removed', 'checkout did too many unrelated jobs', 'It is faster'], 1, 'checkout can also overwrite files. switch only ever moves between branches.'),
  'merge-basics': ask('When does Git fast-forward?', ['When there are no conflicts', 'When the receiving branch has no new commits of its own', 'When you ask for it'], 1, 'With nothing to combine, Git only needs to move the label.'),
  'git-merge': ask('You are on feature and run git merge main. What happens?', ['feature goes into main', 'main goes into feature', 'Both branches change'], 1, 'The branch you are standing on is the one that receives.'),
  'merge-conflicts': ask('You staged a conflicted file without editing it. What happens when you commit?', ['Git refuses', 'The markers become part of your project', 'Git picks a side for you'], 1, 'Staging tells Git that you have settled it. Git does not check.'),
  'abort-merge': ask('What does git merge --abort throw away?', ['Both branches', 'Only the unfinished merge', 'Your last commit'], 1, 'You return to where you were just before you typed git merge.'),
  'rebase-basics': ask('After a rebase, are your commits the same commits?', ['Yes, only moved', 'No, they are new copies with new ids', 'Only the first one changes'], 1, 'A commit includes its parent. Give it a new parent and it becomes a new commit.'),
  'git-rebase': ask('Which branch should you stand on to put feature on top of main?', ['main', 'feature', 'Either'], 1, 'Rebase moves the branch you are standing on. Merge is the other way round.'),
  'interactive-rebase': ask('What does squash do to a commit?', ['Deletes its changes', 'Combines it with the commit above', 'Hides it from the log'], 1, 'The changes stay. The two commits become one.'),
  'force-push': ask('What does --force-with-lease protect you from?', ['Conflicts', "Erasing a teammate's push you have not seen", 'Typing the wrong branch'], 1, 'It refuses if the server has moved since you last fetched.'),
  'git-fetch': ask('After git fetch, which of your files have changed?', ['None', 'Only the ones your teammate edited', 'All of them'], 0, 'Fetch updates origin/main and leaves your branch and files alone. That is why it is always safe.'),
  'git-pull': ask('What is git pull made of?', ['A fetch, then a merge or rebase', 'A push and a fetch', 'A clone'], 0, 'If a pull worries you, run the two halves yourself: fetch, look, then merge.'),
  'push-refused': ask('Your push is refused with "fetch first". What is the worst reply?', ['git pull, then push', 'git push --force', 'git fetch, then look at what changed'], 1, "Forcing would delete your teammate's commits from the server."),
  'pull-requests': ask('A reviewer asks for a change. What do you do?', ['Close it and open a new pull request', 'Commit to the same branch and push', 'Edit main directly'], 1, 'A pull request follows its branch. Push again and it updates.'),
  'git-stash': ask('Does git stash put aside brand-new, untracked files?', ['Yes, always', 'Only with -u', 'Never'], 1, 'By default it takes changes to files Git already knows. Add -u to include new ones.'),
  'git-revert': ask('Why revert rather than reset on a shared branch?', ['It is quicker', 'It adds to history instead of rewriting it', 'reset does not work on main'], 1, 'Everyone else can simply pull the undo. A rewritten branch would clash with their copies.'),
  'cherry-pick': ask('You cherry-pick a commit. What happens to the original?', ['It moves', 'It stays, and you get a copy', 'It is deleted'], 1, 'The copy has a new parent, so it also has a new id.'),
  'git-reflog': ask('What can the reflog not bring back?', ['A commit removed by reset', 'A deleted branch', 'Edits you never committed'], 2, 'The reflog remembers commits. Work that was never committed was never recorded, so commit early.'),
};
