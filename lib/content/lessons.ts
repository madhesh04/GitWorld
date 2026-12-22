import type { Demo } from '@/components/git/GraphPlayer';

export type Block =
  | { type: 'p' | 'h' | 'note'; text: string }
  | { type: 'code'; lines: string[] }
  | { type: 'image'; src: string; alt: string }
  | { type: 'play'; demo: Demo }
  | { type: 'compare'; bad: string[]; good: string[] };

const p = (text: string): Block => ({ type: 'p', text });
const h = (text: string): Block => ({ type: 'h', text });
const note = (text: string): Block => ({ type: 'note', text });
const code = (...lines: string[]): Block => ({ type: 'code', lines });
const play = (demo: Demo): Block => ({ type: 'play', demo });

type Setup = NonNullable<Demo['setup']>;

const FORK: Setup = [
  'git init', 'git add .', 'git commit -m "feat: raise the gate"',
  'git switch -c feature', { 'torch.txt': 'lit\n' }, 'git add .', 'git commit -m "feat: light a torch"',
  { 'rope.txt': 'coiled\n' }, 'git add .', 'git commit -m "feat: hang a rope"', 'git switch main',
];
const DIVERGED: Setup = [...FORK, { 'guard.txt': 'awake\n' }, 'git add .', 'git commit -m "feat: post a guard"'];
const CONFLICT: Setup = [
  'git init', 'git add .', 'git commit -m "feat: raise the gate"',
  'git switch -c feature', { 'banner.txt': 'Banner: crimson\n' }, 'git commit -am "feat: crimson banner"',
  'git switch main', { 'banner.txt': 'Banner: gold\n' }, 'git commit -am "feat: gold banner"',
];
const GATE = { 'gate.txt': 'open\n' };
const BANNER = { 'banner.txt': 'Banner: plain\n' };

/** Lines starting with "$ " are commands; the rest is output. */
export const LESSON_BODY: Record<string, Block[]> = {
  'install-git': [
    p('You can play all of GitWorld without installing anything: the terminal here behaves like the real one. To use Git on your own projects, you need it on your machine.'),
    { type: 'image', src: '/assets/lessons/install-git.png', alt: '' },
    h('Install it'),
    p('**Windows**: download the installer from [git-scm.com/downloads](https://git-scm.com/downloads) and keep the default choices. It adds **Git Bash**, a terminal where every command in this game works.'),
    p('**macOS**: open Terminal and run `git --version`. If Git is missing, macOS offers to install it. With Homebrew, `brew install git` works too.'),
    p('**Linux**: use your package manager. On Ubuntu or Debian, that is `sudo apt install git`.'),
    h('Tell Git who you are'),
    p('Every commit records an author. Git asks for this once per machine, and it will refuse to commit until it knows.'),
    code('$ git config --global user.name "Your Name"', '$ git config --global user.email "you@example.com"'),
    note('Use the email address from your GitHub account. That is how GitHub links commits to your profile.'),
    h('Check that it worked'),
    code('$ git --version', 'git version 2.43.0'),
    p('Any version from 2.23 onwards has every command you will meet here.'),
  ],
  'what-is-git': [
    p('You have probably made a folder like this before.'),
    code('report.doc', 'report_v2.doc', 'report_v2_final.doc', 'report_v2_final_REAL.doc'),
    p('Git replaces that pile with one file and a **history**. Each time you reach a point worth keeping, you save a snapshot of the whole project, called a **commit**. You can compare any two commits, return to an earlier one, or see who changed a line and why.'),
    h('Watch a history grow'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"'],
      steps: [
        { write: { 'gate.txt': 'open\npainted\n' }, run: 'git commit -am "style: paint the gate"', say: 'A second snapshot. The line shows which commit it grew from.' },
        { write: { 'gate.txt': 'open\npainted\nguarded\n' }, run: 'git commit -am "feat: post a guard"', say: 'A third. The traveler marks where you are now.' },
        { run: 'git log --oneline', say: 'The same history as text, newest first.' },
      ],
    }),
    h('Three ideas to carry with you'),
    p('**Repository**: a folder whose history Git keeps. **Commit**: one snapshot, with a message and a link to the commit before it. **Branch**: a name that points at a commit and moves forward as you work.'),
    note('Git runs entirely on your machine. GitHub is a separate website that stores copies of repositories so people can share them.'),
  ],
  'git-init': [
    p('A folder becomes a repository the moment you run `git init` inside it.'),
    code('$ git init', 'Initialized empty Git repository in ~/project/.git/'),
    p('Your files are untouched. Git adds one hidden folder, `.git`, and keeps the entire history there. Delete `.git` and you have an ordinary folder again, with no history.'),
    h('Try it'),
    play({
      files: { 'README.md': '# My village\n' }, lanes: true,
      steps: [
        { run: 'git status', say: 'Git refuses: this is only a folder so far.' },
        { run: 'git init', say: 'Now it is a repository, though its history is empty.' },
        { run: 'git status', say: 'Git can see README.md, but calls it untracked. It will not save a file until you ask.' },
        { run: 'git add README.md', say: 'You asked. The file is now staged for the first commit.' },
        { run: 'git commit -m "docs: add readme"', say: 'The first commit, and the first point on the road.' },
      ],
    }),
    note('Common mistake: running `git init` in your home folder or desktop. Check where you are with `pwd` first. If you slip, delete the `.git` folder that appeared there.'),
  ],
  'git-clone': [
    p('More often than not, the project already exists and you want a copy. `git clone` downloads a repository together with **its whole history**, not only the latest files.'),
    code('$ git clone https://github.com/gitworld/starter.git', "Cloning into 'starter'...", 'Receiving objects: 100% (9/9), done.'),
    p('It creates a new folder named after the repository. You still have to step into it.'),
    play({
      steps: [
        { run: 'git clone https://github.com/gitworld/starter.git', say: 'A folder called starter now sits here. You are still outside it, so there is no map yet.' },
        { run: 'cd starter', say: 'Inside, you have every commit the authors made.' },
        { run: 'git remote -v', say: 'The clone remembers where it came from, under the name origin.' },
      ],
    }),
    note('Clone next to your other projects, not inside one. A repository inside a repository confuses Git, and people.'),
    p('`git init` starts something new. `git clone` joins something that exists. You need one or the other, never both.'),
  ],
  'github-setup': [
    p('Git keeps history on your machine. **GitHub** keeps a copy online, so others can see it, contribute to it, and save you when your laptop fails.'),
    { type: 'image', src: '/assets/lessons/github-cloud.png', alt: '' },
    p('A copy that lives elsewhere is called a **remote**. By convention the main one is named `origin`. You send commits to it with `git push` and collect other people\'s with `git pull`.'),
    play({
      setup: ['git clone https://github.com/gitworld/starter.git', 'cd starter'],
      steps: [
        { write: { 'well.txt': 'deep\n' }, run: 'git add . && git commit -m "feat: dig a well"', say: 'Your main moved. origin/main did not: GitHub has not heard about this commit.' },
        { run: 'git status', say: 'Git tells you the same thing in words: you are ahead by one.' },
        { run: 'git push', say: 'Now both agree.' },
      ],
    }),
    h('Words you will see on GitHub'),
    p('**Pull request**: a proposal to merge your branch, with a place to discuss it. **Issue**: a note about a bug or an idea. **Fork**: your own copy of someone else\'s repository. **Actions**: scripts that run when you push, usually tests.'),
    note('You can create a free account at [github.com](https://github.com). You do not need one to finish this game.'),
  ],
  'git-status': [
    p('`git status` answers one question: what would happen if I committed right now? It changes nothing, so run it as often as you like.'),
    play({
      files: { 'README.md': '# Plains\n' }, setup: ['git init', 'git add .', 'git commit -m "docs: add readme"'], lanes: true,
      steps: [
        { run: 'git status', say: 'Clean: your files match the last commit.' },
        { write: { 'README.md': '# Plains\nWindy.\n', 'hero.js': 'go()\n' }, run: 'git status', say: 'Two kinds of change. README.md is modified. hero.js is untracked, because Git has never saved it.' },
      ],
    }),
    note('When you are lost, run `git status`. It usually prints the exact command that gets you out.'),
  ],
  'git-add': [
    p('A commit does not have to include everything you changed. You choose what goes in by **staging** it with `git add`.'),
    note('Think of packing a suitcase. Staging is putting things in; the commit is closing the lid.'),
    play({
      files: { 'README.md': '# Plains\n' }, setup: ['git init', 'git add .', 'git commit -m "docs: add readme"', { 'hero.js': 'go()\n', 'notes.txt': 'buy arrows\n' }], lanes: true,
      steps: [
        { run: 'git add hero.js', say: 'Only hero.js moved. notes.txt stays out of the next commit.' },
        { run: 'git restore --staged hero.js', say: 'Changed your mind? This takes it back out and leaves your work alone.' },
        { run: 'git add .', say: 'A dot means everything in this folder. Handy, and the usual way secrets get committed by accident.' },
      ],
    }),
  ],
  'git-diff': [
    p('`git status` names the files that changed. `git diff` shows the lines.'),
    code('$ git diff', '- const speed = 10;', '+ const speed = 20;'),
    p('Lines with `-` were removed, lines with `+` were added. A changed line appears as one of each.'),
    play({
      files: { 'hero.js': 'speed = 10\n' }, setup: ['git init', 'git add .', 'git commit -m "feat: add hero"', { 'hero.js': 'speed = 20\n' }], lanes: true,
      steps: [
        { run: 'git diff', say: 'What you changed but have not staged.' },
        { run: 'git add hero.js', say: 'Stage it.' },
        { run: 'git diff', say: 'Now there is no output. Plain git diff ignores staged changes.' },
        { run: 'git diff --staged', say: 'This is what the next commit will contain.' },
      ],
    }),
    note('Read your own diff before every commit. It is the cheapest review you will ever get, and it catches leftover debug lines and secrets.'),
  ],
  'commit-basics': [
    p('A **commit** is a snapshot of your whole project, plus a message, an author and a link to the commit before it. That link is what turns separate snapshots into a history.'),
    play({
      files: GATE, setup: ['git init', 'git add .'],
      steps: [
        { run: 'git commit -m "feat: raise the gate"', say: 'The first commit has nothing before it.' },
        { write: { 'gate.txt': 'open\noiled\n' }, run: 'git commit -am "fix: oil the hinges"', say: 'The second links back to the first.' },
        { run: 'git show', say: 'Inside a commit: its id, author, message and changes.' },
      ],
    }),
    note('The long id is computed from the contents. Change anything and you get a different id, which means a different commit.'),
  ],
  'git-commit': [
    p('`git commit` saves everything you have staged. The message after `-m` explains why, to teammates and to you in six months.'),
    code('$ git add hero.js', '$ git commit -m "feat: add hero"'),
    play({
      files: { 'hero.js': 'go()\n', 'map.txt': 'north\n' }, setup: ['git init'], lanes: true,
      steps: [
        { run: 'git add hero.js', say: 'Stage one of two files.' },
        { run: 'git commit -m "feat: add hero"', say: 'Only the staged file was saved. map.txt is still waiting.' },
        { run: 'git commit -m "feat: add map"', say: 'Nothing is staged, so there is nothing to commit. This catches everyone at least once.' },
      ],
    }),
    h('Messages worth reading'),
    { type: 'compare', bad: ['fix', 'update stuff', 'asdfgh'], good: ['feat: add login form', 'fix: stop crash on empty cart', 'docs: explain setup on Windows'] },
    p('Prefixes such as `feat:` and `fix:` are a common convention, not a rule of Git.'),
  ],
  amend: [
    p('You committed, then noticed a typo or a forgotten file. `--amend` replaces the last commit with a corrected one.'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"', { 'moat.txt': 'deep\n' }, 'git add .', 'git commit -m "feat: dig teh moat"'],
      steps: [
        { run: 'git commit --amend -m "feat: dig the moat"', say: 'A new commit took the place of the old one. The faded original is no longer part of your branch.' },
        { write: { 'bridge.txt': 'oak\n' }, run: 'git add bridge.txt && git commit --amend --no-edit', say: 'Stage a forgotten file and amend again, keeping the message.' },
      ],
    }),
    note('Amend only commits you have not pushed. Once others have the old one, replacing it causes confusion.'),
  ],
  log: [
    p('`git log` prints history, newest first. On its own it is long. `--oneline` gives each commit one line, and `--graph` draws the branches.'),
    play({
      files: GATE, setup: [...DIVERGED, 'git merge feature'],
      steps: [
        { run: 'git log -n 2', say: 'The full form, limited to two commits.' },
        { run: 'git log --oneline', say: 'One line each.' },
        { run: 'git log --oneline --graph', say: 'The same picture as the map above, drawn in text.' },
      ],
    }),
    note('In a real terminal, a long log opens in a pager. Press `q` to leave it.'),
  ],
  'branch-basics': [
    p('A **branch** is a name that points at a commit. That is all. Creating one copies nothing, which is why people make them for every small task.'),
    p('When you commit, the branch you are on moves to the new commit. The others stay where they are.'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"'],
      steps: [
        { run: 'git branch feature', say: 'Two names, one commit. Nothing was copied.' },
        { run: 'git switch feature', say: 'You stand on feature now. Its label is filled in.' },
        { write: { 'torch.txt': 'lit\n' }, run: 'git add . && git commit -m "feat: light a torch"', say: 'feature moved forward. main stayed behind, safe from your experiment.' },
        { run: 'git switch main', say: 'Go back, and torch.txt disappears from the folder. It is not lost: it belongs to feature.' },
      ],
    }),
    note('Common mistake: starting work and only then noticing you are on main. No harm done. `git switch -c <name>` takes your uncommitted changes with you.'),
  ],
  'git-branch': [
    p('`git branch` lists, creates, renames and deletes branches. It never moves you.'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"'],
      steps: [
        { run: 'git branch feature-login', say: 'Created. You are still on main.' },
        { run: 'git branch', say: 'The asterisk marks where you are.' },
        { run: 'git branch -m feature-login login', say: 'Renamed.' },
        { run: 'git branch -d login', say: 'Deleted. Git refuses this if the branch holds commits you would lose.' },
      ],
    }),
    note('Name branches after the work, not the person: `fix-login-timeout` still makes sense to someone else next month. `johns-branch` does not.'),
  ],
  'git-checkout': [
    p('`git checkout` moves you to another branch and updates your files to match it. It is the older command, and you will see it in most tutorials.'),
    play({
      files: GATE, setup: FORK, lanes: true,
      steps: [
        { run: 'git checkout feature', say: 'The files changed to match feature.' },
        { run: 'git checkout -b experiment', say: '-b creates a branch and moves to it in one step.' },
        { run: 'git checkout main', say: 'And back again.' },
      ],
    }),
    note('Uncommitted changes come along when you move. If they would be overwritten, Git stops and tells you.'),
  ],
  'git-switch': [
    p('`checkout` does several unrelated jobs, so Git 2.23 split it. `git switch` moves between branches. `git restore` undoes changes to files.'),
    code('$ git switch main          # was: git checkout main', '$ git switch -c new-idea   # was: git checkout -b new-idea', '$ git restore hero.js      # was: git checkout -- hero.js'),
    play({
      files: GATE, setup: FORK,
      steps: [
        { run: 'git switch -c new-idea', say: '-c means create.' },
        { run: 'git switch -', say: 'A dash returns to the previous branch.' },
        { run: 'git switch typo', say: 'Unlike checkout, a mistake here can never touch your files.' },
      ],
    }),
  ],
  'merge-basics': [
    p('You built something on a branch and it works. **Merging** brings those commits into another branch.'),
    p('What happens depends on one thing: did the other branch move while you were away?'),
    h('If it did not: fast-forward'),
    play({ files: GATE, setup: FORK, steps: [{ run: 'git merge feature', say: 'main had nothing new, so Git slid its label forward. No new commit was needed.' }] }),
    h('If it did: a merge commit'),
    play({ files: GATE, setup: DIVERGED, steps: [{ run: 'git merge feature', say: 'Both sides had new work. Git made a commit with two parents, joining the roads.' }] }),
    p('To combine the two, Git finds the last commit both branches share and compares each side with it. Changes made on only one side are taken automatically. That covers most merges.'),
    note('Neither kind is better. A fast-forward gives a straight line; a merge commit records that a branch existed.'),
  ],
  'git-merge': [
    p('The command reads as "bring that branch **into this one**". So first go to the branch that should receive the work.'),
    code('$ git switch main', '$ git merge feature'),
    play({
      files: GATE, setup: [...DIVERGED, 'git switch feature'],
      steps: [
        { run: 'git switch main', say: 'Stand where the work should land.' },
        { run: 'git merge feature', say: 'main now contains everything. feature has not moved.' },
        { run: 'git branch -d feature', say: 'The label can go. Its commits stay, because main leads to them.' },
      ],
    }),
    note('Common mistake: merging while standing on the feature branch. That pulls main into feature. Nothing breaks, but main does not get your work.'),
    p('Before you merge, commit or discard your unfinished changes. Git refuses to merge over work it might destroy.'),
  ],
  'merge-conflicts': [
    p('Git combines changes to different lines without help. When both sides changed **the same line**, it cannot know which one you want, so it stops and asks. That is a **conflict**: a question, not an error.'),
    p('Inside the file, Git writes both versions between markers. The branch you are on comes first, the one you are merging second.'),
    code('<<<<<<< HEAD', 'Banner: gold     (your side)', '=======', 'Banner: crimson  (theirs)', '>>>>>>> feature'),
    h('Settle one, step by step'),
    play({
      files: BANNER, setup: CONFLICT, lanes: true,
      steps: [
        { run: 'git merge feature', say: 'Git stopped halfway. banner.txt needs a decision.' },
        { run: 'cat banner.txt', say: 'Both versions are in the file, between markers.' },
        { write: { 'banner.txt': 'Banner: gold and crimson\n' }, run: 'cat banner.txt', say: 'You edit the file: write what it should say and delete all three marker lines.' },
        { run: 'git add banner.txt', say: 'Staging the file tells Git this one is settled.' },
        { run: 'git commit', say: 'With nothing left to settle, committing finishes the merge.' },
      ],
    }),
    note('Git only checks that you staged the file, not that you fixed it. Search for `<<<<<<<` before you commit, or the markers become part of your project.'),
    p('The right answer is not always one side or the other. Read both, work out what each person wanted, and write the line that satisfies both.'),
  ],
  'abort-merge': [
    p('You started a merge, saw nine conflicts, and it is Friday evening. You can walk away.'),
    play({
      files: BANNER, setup: CONFLICT, lanes: true,
      steps: [
        { run: 'git merge feature', say: 'A conflict.' },
        { run: 'git merge --abort', say: 'Everything is back to how it was before the merge. Both branches are intact.' },
      ],
    }),
    p('Aborting works any time before the final commit. It discards the choices you made while resolving, and nothing else.'),
    note('To make big conflicts rarer, merge `main` into your branch often. Several small conflicts beat one large one.'),
  ],
  'rebase-basics': [
    p('Merging joins two roads. **Rebasing** picks up your commits and lays them again at the end of another branch, as if you had started from there.'),
    play({
      files: GATE, setup: [...DIVERGED, 'git switch feature'],
      steps: [{ run: 'git rebase main', say: 'Your two commits were replayed after the newest commit on main. The faded originals are what they replaced.' }],
    }),
    p('The result is a straight line that is easy to read. The cost is that the replayed commits are **new commits** with new ids.'),
    note('Rebase work that is only yours. If other people have your branch, rewriting it pulls the ground from under them.'),
  ],
  'git-rebase': [
    p('Stand on the branch you want to move and name the branch it should sit on. This is the reverse of merging, where you stand on the receiver.'),
    code('$ git switch feature', '$ git rebase main'),
    play({
      files: GATE, setup: DIVERGED,
      steps: [
        { run: 'git switch feature', say: 'Stand on the branch that will move.' },
        { run: 'git rebase main', say: 'Its commits are replayed one at a time on top of main.' },
        { run: 'git switch main', say: 'Now main can catch up.' },
        { run: 'git merge feature', say: 'A fast-forward: one straight line, no merge commit.' },
      ],
    }),
    p('If a commit conflicts, Git pauses on it. Fix the file, `git add` it, then run `git rebase --continue`. To give up and return to where you started, run `git rebase --abort`.'),
  ],
  'interactive-rebase': [
    p('Before sharing a branch, you may want to tidy it: combine a "fix typo" commit with the one it fixes, or reword a message. `git rebase -i` opens a list of your commits and lets you decide what happens to each.'),
    code('$ git rebase -i HEAD~3', 'pick   a1b2c3d feat: add login form', 'squash b2c3d4e fix typo', 'reword c3d4e5f add tests'),
    p('**pick** keeps a commit. **squash** folds it into the one above and joins their messages. **fixup** does the same but keeps only the first message. **reword** changes its message. **drop** removes it. Reorder the lines to reorder the commits.'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"', { 'torch.txt': 'lti\n' }, 'git add .', 'git commit -m "feat: light a torch"', { 'torch.txt': 'lit\n' }, 'git commit -am "fix typo"', { 'rope.txt': 'coiled\n' }, 'git add .', 'git commit -m "feat: hang a rope"'],
      steps: [{ run: 'git rebase -i HEAD~3', plan: ['pick', 'fixup', 'pick'], say: 'We chose fixup for "fix typo", which folds it into the commit above and keeps that message. Three commits became two.' }],
    }),
    note('In a real terminal this list opens in a text editor. You change the first word of each line, save and close. Here you get buttons instead.'),
  ],
  'force-push': [
    p('After a rebase or an amend, your branch no longer contains the commits you pushed earlier. A normal push is refused, because it would throw them away.'),
    play({
      setup: ['git clone https://github.com/gitworld/starter.git', 'cd starter', { 'well.txt': 'depe\n' }, 'git add .', 'git commit -m "feat: dig a well"', 'git push'],
      steps: [
        { write: { 'well.txt': 'deep\n' }, run: 'git commit -a --amend --no-edit', say: 'Your main and origin/main now disagree.' },
        { run: 'git push', say: 'Refused. GitHub has a commit that your branch lost.' },
        { run: 'git push --force-with-lease', say: 'The remote now matches yours.' },
      ],
    }),
    note('Prefer `--force-with-lease` to `--force`. It stops if someone else pushed since you last looked, instead of erasing their work. Never force-push a branch that others share.'),
  ],
  'git-fetch': [
    p('Other people push while you work, and your repository does not know until it asks. `git fetch` asks. It downloads new commits and updates your record of the server, and it touches nothing of yours.'),
    p('That record has its own name: `origin/main` is where main was on the server **the last time you looked**.'),
    play({
      setup: ['git clone https://github.com/gitworld/starter.git', 'cd starter'],
      steps: [
        { mate: { branch: 'main', message: 'feat: open a tavern', files: { 'tavern.txt': 'open\n' } }, say: 'A teammate just pushed. Nothing changed here, because you have not asked.' },
        { run: 'git status', say: 'Git even says you are up to date. It is comparing with the last thing it saw.' },
        { run: 'git fetch', say: 'Now you can see their commit. origin/main moved. Your main did not.' },
        { run: 'git log --oneline main..origin/main', say: 'Two dots mean: what does the second one have that the first does not?' },
      ],
    }),
    note('Because fetch never changes your files, you can run it at any moment, even in the middle of something.'),
  ],
  'git-pull': [
    p('`git pull` is two commands in one: a fetch, then a merge of what arrived. If only the server has moved, that is a fast-forward and you will hardly notice.'),
    play({
      setup: ['git clone https://github.com/gitworld/starter.git', 'cd starter'],
      steps: [
        { mate: { branch: 'main', message: 'feat: open a tavern', files: { 'tavern.txt': 'open\n' } }, say: 'A teammate pushes.' },
        { run: 'git pull', say: 'Fetched and fast-forwarded in one go.' },
      ],
    }),
    h('When you have both moved'),
    p('If you also have commits of your own, the histories have split, and Git asks how you want them joined.'),
    play({
      setup: ['git clone https://github.com/gitworld/starter.git', 'cd starter', { 'well.txt': 'deep\n' }, 'git add .', 'git commit -m "feat: dig a well"'],
      steps: [
        { mate: { branch: 'main', message: 'feat: open a tavern', files: { 'tavern.txt': 'open\n' } }, say: 'You each have a commit that the other lacks.' },
        { run: 'git pull', say: 'Git stops and explains the choice. Nothing is broken.' },
        { run: 'git pull --rebase', say: 'Your commit was replayed after theirs. `--no-rebase` would have made a merge commit instead.' },
      ],
    }),
    note('Teams usually settle on one style. `git config --global pull.rebase true` makes rebasing the default, so Git stops asking.'),
  ],
  'push-refused': [
    p('Sooner or later you will see this.'),
    code('$ git push', '! [rejected]        main -> main (fetch first)', 'error: failed to push some refs'),
    p('It looks alarming and means something simple: the server has a commit you do not. If Git accepted your push, that commit would vanish from main. So it asks you to bring the new work in first.'),
    play({
      setup: ['git clone https://github.com/gitworld/starter.git', 'cd starter', { 'well.txt': 'deep\n' }, 'git add .', 'git commit -m "feat: dig a well"'],
      steps: [
        { mate: { branch: 'main', message: 'feat: open a tavern', files: { 'tavern.txt': 'open\n' } }, say: 'Your teammate is a minute faster.' },
        { run: 'git push', say: 'Refused. Your commit is safe, and so is theirs.' },
        { run: 'git pull --rebase', say: 'Bring theirs in and put yours on top.' },
        { run: 'git push', say: 'Accepted. Nobody lost anything.' },
      ],
    }),
    note('Never answer this message with `--force`. That deletes the commit Git is trying to protect. Forcing is only for a branch that you alone use and have rewritten on purpose.'),
  ],
  'pull-requests': [
    p('On most teams nobody pushes straight to main. You push a branch and open a **pull request**: a page that says "here is a change, please look before it goes in". GitLab calls the same thing a merge request.'),
    h('How one goes'),
    p('**1.** Create a branch and commit to it. **2.** Push the branch. **3.** Open the pull request on the website. **4.** Someone reads it and asks for changes. **5.** You commit again and push, and the pull request updates itself. **6.** It is approved and merged on the server.'),
    p('Then comes the step everyone forgets: the merge happened **on the server**, so your own main is now behind. Switch to it and pull.'),
    play({
      setup: ['git clone https://github.com/gitworld/starter.git', 'cd starter'],
      steps: [
        { run: 'git switch -c add-bridge', say: 'A branch for one change.' },
        { write: { 'bridge.txt': 'oak\n' }, run: 'git add . && git commit -m "feat: build a bridge"', say: 'The change itself.' },
        { run: 'git push -u origin add-bridge', say: 'The server has the branch now, and GitHub offers to open a pull request. -u links the two, so next time `git push` is enough.' },
      ],
    }),
    note('Keep pull requests small. A reviewer reads fifty lines with care and skims five hundred.'),
  ],
  'git-stash': [
    p('You are halfway through something, too rough to commit, and you need to be on another branch. `git stash` takes your uncommitted changes off the table and keeps them for later.'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"', 'git branch hotfix', { 'gate.txt': 'open\nhalf-painted\n' }], lanes: true,
      steps: [
        { run: 'git stash', say: 'The folder is clean again. Your edit is in the stash.' },
        { run: 'git switch hotfix', say: 'Go and do the urgent thing.' },
        { run: 'git switch main', say: 'Come back.' },
        { run: 'git stash pop', say: 'Your half-finished edit returns, and the stash is empty.' },
      ],
    }),
    p('`git stash list` shows what is waiting. `git stash push -m "half-painted gate"` gives it a name, which you will be grateful for when there are three of them.'),
    note('A stash is for minutes or hours. If the work will wait for days, commit it to a branch instead. Forgotten stashes are where work goes to die.'),
  ],
  'git-revert': [
    p('A bad commit is on main and everyone has pulled it. Removing it from history would leave everyone with a different past from yours. Instead, `git revert` adds a **new commit that does the opposite**.'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"', { 'gate.txt': 'removed\n' }, 'git commit -am "chore: remove the gate"', { 'rope.txt': 'coiled\n' }, 'git add .', 'git commit -m "feat: hang a rope"'], lanes: true,
      steps: [
        { run: 'git log --oneline', say: 'Find the commit to undo. Here it is the middle one, which HEAD~1 also names.' },
        { run: 'git revert HEAD~1', say: 'The gate is back, and so is the record of what happened. The rope was not touched.' },
      ],
    }),
    h('Which undo do I need?'),
    p('**Not committed yet**: `git restore <file>`. **Committed but not pushed**: `git commit --amend` or `git reset`. **Already shared**: `git revert`.'),
    note('Reverting an old commit can conflict, if later work changed the same lines. You settle it exactly like a merge conflict.'),
  ],
  'cherry-pick': [
    p('Sometimes you want one commit from another branch and not the rest: a bug fix sitting among unfinished experiments, say. `git cherry-pick` copies a single commit onto the branch you are on.'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"', 'git switch -c experiment', { 'gate.txt': 'open\noiled\n' }, 'git commit -am "fix: oil the hinges"', { 'moat.txt': 'crocodiles?\n' }, 'git add .', 'git commit -m "wip: crocodiles"', 'git switch main'],
      steps: [
        { run: 'git log --oneline experiment', say: 'You want the fix, not the crocodiles.' },
        { run: 'git cherry-pick experiment~1', say: 'A copy of the fix is on main. The original has not moved.' },
      ],
    }),
    note('It is a copy, so the same change now exists as two commits. If you find yourself picking many commits from one branch, you probably want to merge or rebase it.'),
  ],
  'git-reflog': [
    p('Git is hard to lose work in. Even after a reset, a bad rebase or a deleted branch, the commits are still there. You have only lost the **name** that led to them.'),
    p('`git reflog` is the list of everywhere HEAD has been. `HEAD@{1}` means "where I was one move ago".'),
    play({
      files: GATE, setup: ['git init', 'git add .', 'git commit -m "feat: raise the gate"', { 'torch.txt': 'lit\n' }, 'git add .', 'git commit -m "feat: light a torch"', { 'rope.txt': 'coiled\n' }, 'git add .', 'git commit -m "feat: hang a rope"'],
      steps: [
        { run: 'git reset --hard HEAD~2', say: 'A disaster: two commits gone. The map shows them faded, because no branch leads there.' },
        { run: 'git log --oneline', say: 'The log agrees. They are not in your history.' },
        { run: 'git reflog', say: 'But the reflog remembers. HEAD@{1} is where you stood before the reset.' },
        { run: 'git reset --hard HEAD@{1}', say: 'Everything is back.' },
      ],
    }),
    note('Two limits. Git clears out unreachable commits after a few weeks at the earliest, and it can only bring back what was committed. `reset --hard` destroys uncommitted edits for good.'),
  ],
};
