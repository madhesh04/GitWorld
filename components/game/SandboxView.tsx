'use client';
import { useState } from 'react';
import { PullPanel } from '@/components/git/PullPanel';
import { useSim } from '@/components/git/useSim';
import { createWorld, currentRepo, type World } from '@/lib/git';
import { play, playAll } from '@/lib/game/steps';
import { Bench } from './Bench';

const STARTS: { name: string; world: () => World }[] = [
  { name: 'Empty folder', world: () => createWorld({ 'README.md': '# Untitled\n' }) },
  { name: 'Small project', world: () => createWorld({ 'README.md': '# Village\n' }, ['git init', 'git add .', 'git commit -m "docs: add readme"', { 'well.txt': 'deep\n' }, 'git add .', 'git commit -m "feat: dig a well"', { 'well.txt': 'deep\nmossy\n' }]) },
  { name: 'Two branches', world: () => createWorld({ 'menu.txt': 'Soup: 3\n' }, ['git init', 'git add .', 'git commit -m "feat: open the kitchen"', 'git switch -c feature', { 'menu.txt': 'Soup: 5\n' }, 'git commit -am "feat: raise the price"', { 'bread.txt': 'rye\n' }, 'git add .', 'git commit -m "feat: bake bread"', 'git switch main', { 'menu.txt': 'Soup: 4\n' }, 'git commit -am "feat: raise it a little"']) },
  { name: 'Shared with a team', world: () => playAll(createWorld(), [{ run: 'git clone https://github.com/gitworld/harbor.git' }, { run: 'cd harbor' }]) },
];
const NEWS = ['paint the crane', 'mend the nets', 'count the barrels', 'light the quay', 'feed the gulls'];

export function SandboxView() {
  const [at, setAt] = useState(1);
  const [round, setRound] = useState(0);
  return (
    <main className="arena">
      <div className="brief brief-one">
        <div>
          <h1>Sandbox</h1>
          <p className="muted">Try anything. Nothing here is saved, and nothing can break.</p>
        </div>
        <div className="row" role="group" aria-label="Starting point">
          {STARTS.map((s, i) => <button key={s.name} className={`btn ${i === at ? '' : 'btn-quiet'}`} aria-pressed={i === at} onClick={() => { setAt(i); setRound(round + 1); }}>{s.name}</button>)}
        </div>
      </div>
      <Yard key={round} world={STARTS[at].world} />
    </main>
  );
}

function Yard({ world }: { world: () => World }) {
  const sim = useSim(world, [{ text: 'Type "help" for the commands that work here.', tone: 'hint' }]);
  const [n, setN] = useState(0);
  const shared = !!currentRepo(sim.world)?.origin;
  const mate = () => {
    const what = NEWS[n % NEWS.length];
    sim.adjust(w => play(w, { mate: { branch: 'main', message: what, files: { [`${what.split(' ').at(-1)}.txt`]: `done, round ${Math.floor(n / NEWS.length) + 1}\n` } } }).world, `A teammate pushed "${what}" to main. Run git fetch to see it.`);
    setN(n + 1);
  };
  return (
    <Bench sim={sim} autoFocus>
      {shared && <><div className="pulls"><button className="btn btn-quiet" onClick={mate}>Have a teammate push</button></div><PullPanel sim={sim} /></>}
    </Bench>
  );
}
