'use client';
import { useEffect, useRef, useState } from 'react';
import { useSim } from '@/components/git/useSim';
import type { Check, Task } from '@/lib/content/practice';
import { play } from '@/lib/game/steps';
import { Bench, Goals } from './Bench';
import { Rich } from './Rich';

const greeting = [{ text: 'Type "help" for the commands that work here.', tone: 'hint' as const }];

/** A task in the simulator. Reports once, with whether the worked answer was needed. */
export function TaskBox({ task, onDone }: { task: Task; onDone: (alone: boolean) => void }) {
  const sim = useSim(task.world, greeting);
  const [shown, setShown] = useState(0);
  const [helped, setHelped] = useState(false);
  const reported = useRef(false);
  const met = task.goals.map(g => g.met(sim.world, sim.ran));
  const won = met.every(Boolean);
  const alone = useRef(true);
  alone.current = !helped;
  useEffect(() => { if (won && !reported.current) { reported.current = true; onDone(alone.current); } }, [won, onDone]);

  // The worked answer starts from a clean slate, so it cannot trip over earlier attempts.
  const show = () => {
    if (!helped || shown === 0) { sim.reset(); setHelped(true); }
    const move = task.solution[shown];
    if (!move) return;
    if (move.plan || move.write || move.mate) sim.adjust(w => play(w, move).world, move.run ? `$ ${move.run}` : undefined);
    else sim.run(move.run!);
    setShown(shown + 1);
  };
  const restart = () => { sim.reset(); setShown(0); };

  return (
    <div className="window exercise">
      <div className="exercise-head">
        <p className="rich"><Rich text={task.prompt} /></p>
        <Goals labels={task.goals.map(g => g.label)} met={met} />
        <div className="row">
          {!won && <button type="button" className="btn btn-quiet" onClick={show}>{helped && shown > 0 ? 'Next step' : 'Show me how'}</button>}
          <button type="button" className="btn btn-quiet" onClick={restart}>Start over</button>
          {won && <strong className="done-note" role="status">Done{helped ? '. Try it again on your own when it comes back in practice.' : ', on your own.'}</strong>}
        </div>
      </div>
      <Bench sim={sim} />
    </div>
  );
}

/** One question. A wrong answer explains itself and lets you choose again. */
export function CheckBox({ check, onDone }: { check: Check; onDone: (first: boolean) => void }) {
  const [tried, setTried] = useState<number[]>([]);
  const right = tried.includes(check.answer);
  const pick = (i: number) => {
    if (right || tried.includes(i)) return;
    setTried([...tried, i]);
    if (i === check.answer) onDone(tried.length === 0);
  };
  return (
    <fieldset className="check">
      <legend>{check.q}</legend>
      {check.options.map((o, i) => (
        <button key={o} type="button" onClick={() => pick(i)} disabled={right && i !== check.answer} aria-pressed={tried.includes(i)}
          className={tried.includes(i) ? (i === check.answer ? 'right' : 'wrong') : ''}>{o}{tried.includes(i) && <span>{i === check.answer ? 'Correct' : 'Not this one'}</span>}</button>
      ))}
      <p role="status">{right ? check.why : tried.length ? 'Think about what the lesson said, then choose again.' : ''}</p>
    </fieldset>
  );
}
