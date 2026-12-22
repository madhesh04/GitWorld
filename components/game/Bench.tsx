'use client';
import { useState } from 'react';
import { CommitGraph } from '@/components/git/CommitGraph';
import { FileEditor } from '@/components/git/FileEditor';
import { FileLanes } from '@/components/git/FileLanes';
import { RebaseEditor } from '@/components/git/RebaseEditor';
import { Terminal } from '@/components/git/Terminal';
import type { Sim } from '@/components/git/useSim';
import { Sprite } from '@/components/art/Sprite';
import { advise } from '@/lib/game/coach';
import { Rich } from './Rich';

/** The working area shared by lessons, challenges, practice and the sandbox. */
export function Bench({ sim, autoFocus, children }: { sim: Sim; autoFocus?: boolean; children?: React.ReactNode }) {
  return (
    <>
      <div className="field">
        <div className="field-term"><Terminal sim={sim} autoFocus={autoFocus} /><Coach sim={sim} /></div>
        <div className="field-map"><CommitGraph world={sim.world} /><FileLanes world={sim.world} onOpen={sim.edit} />{children}</div>
      </div>
      {sim.editing && <FileEditor key={sim.editing} world={sim.world} path={sim.editing} onSave={t => sim.save(sim.editing!, t)} onClose={() => sim.edit(null)} />}
      {sim.plan && <RebaseEditor world={sim.world} plan={sim.plan} onDone={sim.settle} />}
    </>
  );
}

/** Speaks up after two failures in a row, or when asked. Free of charge. */
function Coach({ sim }: { sim: Sim }) {
  const [asked, setAsked] = useState<string | null>(null);
  const tip = sim.stuck >= 2 || asked === sim.lastLine + sim.log.length ? advise(sim.world, sim.lastLine) ?? 'Nothing looks wrong from here. Read the goals again and compare them with the map.' : null;
  return (
    <div className="coach" aria-live="polite">
      <Sprite name="traveler" size={28} />
      {tip ? <p className="rich"><Rich text={tip} /></p> : <button type="button" className="link" onClick={() => setAsked(sim.lastLine + sim.log.length)}>What is going on here?</button>}
    </div>
  );
}

export function Goals({ labels, met }: { labels: string[]; met: boolean[] }) {
  return (
    <ul className="goals">
      {labels.map((l, i) => <li key={l} className={met[i] ? 'met' : ''}><span className="goal-box">{met[i] && <Sprite name="check" size={16} />}</span><span>{l}<span className="sr">{met[i] ? ', done' : ', not done'}</span></span></li>)}
    </ul>
  );
}
