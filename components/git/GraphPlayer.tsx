'use client';
import { useState } from 'react';
import { createWorld, currentFiles, exec, writeFiles, type Files, type World } from '@/lib/git';
import { CommitGraph } from './CommitGraph';
import { FileLanes } from './FileLanes';

export interface Demo {
  files?: Files;
  setup?: (string | Files)[];
  steps: { run?: string; write?: Files; say: string }[];
  /** Also show where files stand. */
  lanes?: boolean;
}

/** Steps through commands in the real simulator, one press at a time. */
export function GraphPlayer({ demo }: { demo: Demo }) {
  const start = () => createWorld(demo.files, demo.setup);
  const [worlds, setWorlds] = useState<World[]>(() => [start()]);
  const [out, setOut] = useState<string[]>([]);
  const at = worlds.length - 1;
  const step = demo.steps[at];
  const done = demo.steps[at - 1];
  const world = worlds[at];

  const forward = () => {
    if (!step) return;
    const w = step.write ? writeFiles(world, { ...currentFiles(world), ...step.write }) : world;
    const r = step.run ? exec(w, step.run) : { world: w, out: [] };
    setWorlds([...worlds, r.world]);
    setOut(r.out.map(o => o.text));
  };

  return (
    <figure className="player window">
      <CommitGraph world={world} compact />
      {demo.lanes && <FileLanes world={world} />}
      <figcaption aria-live="polite">
        {done ? <><p>{done.say}</p>{done.run && <pre><b>$ {done.run}</b>{out.length ? '\n' + out.slice(0, 9).join('\n') : ''}</pre>}</> : <p>Press the command to run it and watch what happens.</p>}
      </figcaption>
      <div className="row">
        {step ? <button type="button" className="btn" onClick={forward}>{step.run ? <code>{step.run}</code> : 'Next'}</button> : <span className="player-done">That is the whole story.</span>}
        {at > 0 && <button type="button" className="btn btn-quiet" onClick={() => { setWorlds([start()]); setOut([]); }}>Start over</button>}
        <span className="player-count">{at} of {demo.steps.length}</span>
      </div>
    </figure>
  );
}
