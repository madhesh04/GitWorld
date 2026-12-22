'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Scene } from '@/components/art/Scene';
import { Sprite } from '@/components/art/Sprite';
import { CommitGraph } from '@/components/git/CommitGraph';
import { Terminal } from '@/components/git/Terminal';
import { useSim } from '@/components/git/useSim';
import { createWorld, currentRepo, exec, headBranch, history, writeFile, type Repo, type World } from '@/lib/git';
import { LESSONS, ZONES } from '@/lib/game/curriculum';
import { Footer } from './Footer';
import { canSignIn, useGame } from './GameProvider';

const start = () => createWorld({ 'map.txt': 'north\n' }, ['git init', 'git add .', 'git commit -m "feat: draw the map"', { 'sword.txt': 'sharp\n' }, 'git add .']);

/** Puts a found item in the folder, already staged. */
const find = (file: string) => (w: World) => exec(writeFile(w, file, 'found\n'), `git add ${file}`).world;
const has = (r: Repo, branch: string, file: string) => r.branches[branch] !== undefined && r.commits[r.branches[branch]].files[file] !== undefined;

const STEPS: { say: string; run: string; done: (r: Repo) => boolean; then?: { change: (w: World) => World; note: string } }[] = [
  { say: 'You found a sword. It is staged and ready. Commit it to save this moment.', run: 'git commit -m "feat: find a sword"', done: r => has(r, 'main', 'sword.txt') },
  { say: 'A new point on the road. There is a cave ahead, and it looks risky. Explore it on a branch.', run: 'git switch -c cave', done: r => headBranch(r) === 'cave', then: { change: find('torch.txt'), note: 'You found torch.txt. It is staged.' } },
  { say: 'You stand on cave now. Commit the torch you just found, and watch which label moves.', run: 'git commit -m "feat: light a torch"', done: r => has(r, 'cave', 'torch.txt') },
  { say: 'Only cave moved. main is exactly where you left it. Go back to it.', run: 'git switch main', done: r => headBranch(r) === 'main', then: { change: find('shield.txt'), note: 'You found shield.txt. It is staged.' } },
  { say: 'Meanwhile, a shield turned up here. Commit it, and the two roads part.', run: 'git commit -m "feat: pick up a shield"', done: r => has(r, 'main', 'shield.txt') },
  { say: 'Two lines of history, both yours. Bring them together.', run: 'git merge cave', done: r => has(r, 'main', 'torch.txt') && has(r, 'main', 'shield.txt') },
];

export function Landing() {
  const router = useRouter();
  const { account, progress, signIn } = useGame();
  const sim = useSim(start, [{ text: 'This is a working Git terminal. Follow the guide or type your own commands.', tone: 'hint' }]);
  const [at, setAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const step = STEPS[at];
  const played = Object.keys(progress.scores).length > 0;

  const run = (line: string) => {
    const { world } = sim.run(line);
    const repo = currentRepo(world);
    if (step && repo && !repo.op && step.done(repo)) {
      if (step.then) sim.adjust(step.then.change, step.then.note);
      setAt(at + 1);
    }
  };
  const restart = () => { sim.reset(); setAt(0); };
  const enter = async () => {
    const problem = await signIn();
    setError(problem);
  };
  const repo = currentRepo(sim.world);
  const total = repo ? history(repo, repo.branches.main).length : 0;

  return (
    <>
      <div className="landing-top">
        <span className="brand">GitWorld</span>
        {canSignIn && (account ? <Link href="/world">Signed in as {account.name}</Link> : <button className="link" onClick={enter}>Sign in with GitHub</button>)}
      </div>
      <main>
        <div className="landing">
          <div className="landing-head">
            <div>
              <h1>Learn Git by watching it move</h1>
              <p>Type a command and see what it does to your history. Then cross {ZONES.length} lands, from your first repository to rescuing one that went wrong.</p>
            </div>
            <div className="row">
              <Link className="btn" href="/world">{played ? 'Continue playing' : 'Start playing'}</Link>
              <Link className="btn btn-quiet" href="/challenge/merge?practice">Try a battle</Link>
            </div>
          </div>
          {error && <p className="error" role="alert">{error}</p>}

          <div className="window stage">
            <div className="stage-guide">
              <Sprite name="traveler" size={48} />
              <div aria-live="polite">
                <p>{step ? step.say : `That was a real merge: a commit with two parents, and ${total} commits in main. You have used the commands people use every day.`}</p>
                <div className="stage-dots" role="img" aria-label={`${at} of ${STEPS.length} steps done`}>{STEPS.map((_, i) => <i key={i} className={i < at ? 'on' : ''} />)}</div>
              </div>
              {step ? <button className="btn" onClick={() => run(step.run)}><code>{step.run}</code></button>
                : <button className="btn" onClick={() => router.push('/world')}>Start the adventure</button>}
            </div>
            <Terminal sim={sim} onRun={run} placeholder="type the command, or press it above" />
            <div className="stage-map"><CommitGraph world={sim.world} /></div>
          </div>
          <p className="muted" style={{ marginTop: 14 }}>
            Free, with no account needed. Progress is saved in this browser{canSignIn ? ', and signing in with GitHub carries it to your other devices' : ''}. <button className="link" onClick={restart}>Restart this demo</button>
          </p>
        </div>
        <Scene zone="stage" height={52} />
        <div className="about">
          <section><Sprite name="terminal" size={48} /><h2>Commands do something</h2><p>Every branch, merge, conflict and rebase happens in a simulated repository, tested side by side with real Git. Solve a challenge any way that works.</p></section>
          <section><Sprite name="init" size={48} /><h2>{ZONES.length} lands, in order</h2><p>{LESSONS.length} short lessons, each with something to do. They cover working alone, working with others, and getting out of trouble.</p></section>
          <section><Sprite name="merge" size={48} /><h2>Mistakes are safe here</h2><p>Break a repository, lose a branch, bring it back. A coach reads your repository and tells you what is wrong. What you missed comes back for practice.</p></section>
        </div>
        <Footer />
      </main>
    </>
  );
}
