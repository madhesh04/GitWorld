export type ZoneId = 'init' | 'stage' | 'forge' | 'branch' | 'merge' | 'rebase' | 'remote' | 'rescue';

export interface Lesson { id: string; title: string; sub: string; xp: number; minutes: number }
export interface Zone { id: ZoneId; name: string; desc: string; lessons: Lesson[] }

const l = (id: string, title: string, sub: string, xp: number, minutes: number): Lesson => ({ id, title, sub, xp, minutes });

export const ZONES: Zone[] = [
  { id: 'init', name: 'Init Valley', desc: 'Where every repository is born', lessons: [
    l('install-git', 'Installing Git', 'Set up your own machine', 100, 5),
    l('what-is-git', 'What is Git?', 'Snapshots, history and why they matter', 125, 4),
    l('git-init', 'git init', 'Start your first repository', 150, 3),
    l('git-clone', 'git clone', 'Copy a project that already exists', 100, 3),
    l('github-setup', 'GitHub and remotes', 'Where shared code lives', 100, 4),
  ] },
  { id: 'stage', name: 'Staging Plains', desc: 'Where changes wait to be claimed', lessons: [
    l('git-status', 'git status', 'Read the state of your files', 100, 2),
    l('git-add', 'git add', 'Choose what goes in the next commit', 150, 2),
    l('git-diff', 'git diff', 'See exactly what changed', 125, 2),
  ] },
  { id: 'forge', name: 'Commit Forge', desc: "Hammer out your project's history", lessons: [
    l('commit-basics', 'What is a commit?', 'Snapshots with a message and a parent', 125, 2),
    l('git-commit', 'git commit', 'Save your first snapshot', 150, 3),
    l('amend', 'git commit --amend', 'Fix the commit you just made', 150, 2),
    l('log', 'git log', 'Read the story so far', 125, 2),
  ] },
  { id: 'branch', name: 'Branch Forest', desc: 'Diverging paths, parallel timelines', lessons: [
    l('branch-basics', 'What is a branch?', 'A label that moves as you work', 125, 3),
    l('git-branch', 'git branch', 'Create and list branches', 150, 2),
    l('git-checkout', 'git checkout', 'Move between timelines', 150, 2),
    l('git-switch', 'git switch', 'The clearer way to move', 125, 2),
  ] },
  { id: 'merge', name: 'Merge Battlegrounds', desc: 'Resolve conflicts, unite branches', lessons: [
    l('merge-basics', 'Merging 101', 'How two histories become one', 125, 3),
    l('git-merge', 'git merge', 'Bring a branch home', 150, 3),
    l('merge-conflicts', 'Merge conflicts', 'When both sides changed the same line', 200, 5),
    l('abort-merge', 'Aborting a merge', 'Step back and try again', 100, 2),
  ] },
  { id: 'rebase', name: 'Rebase Temple', desc: 'Master the art of rewriting history', lessons: [
    l('rebase-basics', 'What is a rebase?', 'Move the base of your branch', 150, 3),
    l('git-rebase', 'git rebase', 'Replay your work on top of main', 200, 3),
    l('interactive-rebase', 'Interactive rebase', 'Tidy commits before you share them', 250, 3),
    l('force-push', 'git push --force', 'Publish rewritten history safely', 150, 2),
  ] },
  { id: 'remote', name: 'Remote Harbor', desc: 'Trade work with other people', lessons: [
    l('git-fetch', 'git fetch', 'See what others did, without touching your work', 125, 3),
    l('git-pull', 'git pull', 'Bring their work into yours', 150, 4),
    l('push-refused', 'When a push is refused', 'Someone got there first', 175, 4),
    l('pull-requests', 'Pull requests', 'Propose, review, merge', 200, 5),
  ] },
  { id: 'rescue', name: 'Lighthouse Point', desc: 'Find your way back from anything', lessons: [
    l('git-stash', 'git stash', 'Put half-done work aside', 150, 3),
    l('git-revert', 'git revert', 'Undo a commit everyone already has', 175, 3),
    l('cherry-pick', 'git cherry-pick', 'Take one commit, leave the rest', 150, 3),
    l('git-reflog', 'git reflog', 'Recover work you thought was gone', 200, 4),
  ] },
];

export const zoneById = (id: string) => ZONES.find(z => z.id === id);
export const LESSONS = ZONES.flatMap(z => z.lessons);
export const lessonById = (id: string) => LESSONS.find(x => x.id === id);
export const challengeItem = (id: string) => `challenge-${id}`;
export const ALL_ITEMS = [...LESSONS.map(x => x.id), ...ZONES.map(z => challengeItem(z.id)), challengeItem('master')];
