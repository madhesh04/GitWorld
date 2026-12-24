# GitWorld

**Learn Git by watching it move.** Type a command and see what it does to your history, then cross eight lands, from your first repository to rescuing one that went wrong.

[Play it](https://gitnexa.vercel.app), no account needed.

![Six commands in the terminal: commits appear on the graph, a branch splits off, and a merge joins the two lines again](docs/images/demo.gif)

## A look inside

<table>
  <tr>
    <td width="50%"><img src="docs/images/lesson.png" alt="A lesson task: a prompt with goals above a terminal, a commit graph and file lanes"><br><b>Lessons you do.</b> Each task ticks itself off as the repository changes.</td>
    <td width="50%"><img src="docs/images/conflict.png" alt="The file editor open on a merge conflict, with buttons to keep either side or both"><br><b>Real conflicts.</b> Keep one side, keep both, or edit the file yourself.</td>
  </tr>
  <tr>
    <td><img src="docs/images/rebase.png" alt="After a rebase: two commits on top of main, with the originals faded below"><br><b>Rebasing, visible.</b> The faded commits are the originals that were replaced.</td>
    <td><img src="docs/images/pull-request.png" alt="A pull request with a reviewer asking for a change to the README"><br><b>A whole pull request.</b> Push, get reviewed, fix it, merge, pull.</td>
  </tr>
</table>

![The world map at Remote Harbor, with a ship, crates and a crane, and fog over the land not yet reached](docs/images/map.png)

It works on phones too:

![Three phone screens: the map, a merge conflict lesson, and a practice task](docs/images/phone.png)

## What is in it

- **A Git simulator** that keeps real repository state: commits, branches, staging, merges, conflicts, rebases (interactive too), stashes, tags, the reflog, and a server that teammates push to. Challenges check that state, so any route that works counts.
- **A live commit graph** that animates every change, including rebased commits being replayed while the originals fade.
- **8 lands, 32 lessons, 9 challenges.** Every lesson ends with a question, and nearly all have a task to do in the terminal. One challenge is a whole pull request, reviewer included.
- **A coach** that reads the repository and says what is in the way, and a worked answer for every task.
- **Practice.** Finished lessons come back after 1, 3, 7, 16 and 35 days. Anything missed comes back the next day.
- **A sandbox** for trying things.
- **Guest play.** Progress is saved in the browser. Signing in with GitHub adds it to a cloud save, which players can delete from their profile.
- **Pixel art drawn in code**: the map, the scenery and every sprite.

## Run it

You need Node.js 20.9 or later.

```bash
git clone https://github.com/madhesh04/GitWorld.git
cd GitWorld
npm install
npm run dev
```

That is enough for guest mode. To turn on GitHub sign-in:

1. Create a Firebase project with Authentication (GitHub provider) and Firestore.
2. Copy `.env.example` to `.env.local` and fill in the values.
3. Publish the security rules, using the project ID from your Firebase project settings. This replaces the rules the project has now, so copy those first if you may want them back.

```bash
npx firebase-tools login
```

```bash
npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID
```

You can also paste `firestore.rules` into the Firebase console under Firestore Database, Rules.

The rules stop players from reading or changing each other's saves. They cannot stop players from inflating their own XP, which is why there is no leaderboard.

## Test it

```bash
npm test
```

```bash
npm run build && npm run test:e2e
```

The first includes `tests/git`, which runs the same commands through the simulator and through the `git` on your machine and compares files, staging, history, branches and `git status` text. A second clone plays the teammate. It covers scripted scenarios and randomly generated histories; set `BATCH=2` (or 3, 4, ...) to try new random ones.

## Where things are

| Path | What it holds |
|---|---|
| `lib/git` | The simulator. No React, no browser APIs |
| `lib/game` | Challenges, curriculum, levels, progress rules |
| `lib/content` | Lesson text and demos (`lessons.ts`), tasks and questions (`practice.ts`) |
| `lib/firebase` | Sign-in and cloud saves |
| `components/git` | Terminal, commit graph, file editor |
| `components/game` | Screens |
| `components/art` | Sprites and scenery |

## Known limits

- No `bisect`, `blame`, `worktree` or submodules. The terminal says so when you try them.
- Merging branches that already have several common ancestors can differ from Git. No lesson or challenge builds such a history.

## License

MIT. See [LICENSE](LICENSE).
