'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { BADGES, Sprite, titleCase } from '@/components/art/Sprite';
import { CommitGraph } from '@/components/git/CommitGraph';
import { FileEditor } from '@/components/git/FileEditor';
import { FileLanes } from '@/components/git/FileLanes';
import { Terminal } from '@/components/git/Terminal';
import { useSim } from '@/components/git/useSim';
import { CHALLENGES, goalsMet } from '@/lib/game/challenges';
import { ZONES, challengeItem, zoneById } from '@/lib/game/curriculum';
import { levelFor } from '@/lib/game/levels';
import { challengeScore, isUnlocked, totalXp, type Attempt } from '@/lib/game/progress';
import { useGame } from './GameProvider';
import { Locked } from './Locked';
import { Rich } from './Rich';

export function ChallengeView({ id, practice }: { id: string; practice: boolean }) {
  const { progress, ready } = useGame();
  const [round, setRound] = useState(0);
  if (!ready) return <div className="loading" aria-busy="true" />;
  if (!practice && !isUnlocked(progress, id, id === 'master' ? undefined : 'challenge')) {
    const zone = zoneById(id);
    const near = zone && isUnlocked(progress, id);
    return <Locked title="Not yet" body={near ? `Finish the lessons in ${zone.name} to open this challenge.` : zone ? 'You have not reached this land.' : 'Clear all six lands to face the master trial.'} href={near ? `/zone/${id}` : '/world'} action={near ? `Back to ${zone.name}` : 'Back to the map'} />;
  }
  return <Arena key={round} id={id} practice={practice} again={() => setRound(round + 1)} />;
}

function Arena({ id, practice, again }: { id: string; practice: boolean; again: () => void }) {
  const c = CHALLENGES[id];
  const { progress, finish } = useGame();
  const sim = useSim(c.world, [{ text: 'Type "help" for the commands that work here.', tone: 'hint' }]);
  const [hints, setHints] = useState(0);
  const [result, setResult] = useState<{ attempt: Attempt; before: number; after: number; closed: boolean } | null>(null);
  const met = goalsMet(c, sim.world, sim.ran);
  const won = met.every(Boolean);

  useEffect(() => {
    if (!won || result) return;
    const attempt = { hints, mistakes: sim.mistakes };
    const before = totalXp(progress);
    // Saved now, not when the window closes, so leaving early loses nothing.
    if (!practice) finish(challengeItem(id), attempt, true);
    const gain = Math.max(0, challengeScore(id, attempt).total - (progress.scores[challengeItem(id)] ?? 0));
    setResult({ attempt, before, after: before + (practice ? 0 : gain), closed: false });
  }, [won, result, hints, sim.mistakes, progress, practice, finish, id]);

  return (
    <main className="arena">
      <div className="brief">
        <div>
          <h1>{c.title}</h1>
          <p className="rich"><Rich text={c.intro} /></p>
          <div className="row">
            <button className="btn btn-quiet" onClick={() => setHints(hints + 1)} disabled={hints >= c.hints.length}>{hints ? 'Another hint' : 'Show a hint'}</button>
            <button className="btn btn-quiet" onClick={again}>Start over</button>
            <span className="muted">{practice ? 'Practice: no XP, nothing to lose' : hints ? 'Hints used: no bonus this time' : 'No hints used: ×1.5 XP'}</span>
          </div>
          <div aria-live="polite">{c.hints.slice(0, hints).map(h => <p key={h} className="hint rich"><Rich text={h} /></p>)}</div>
        </div>
        <div>
          <h2 className="sr">Goals</h2>
          <ul className="goals">
            {c.goals.map((g, i) => <li key={g.label} className={met[i] ? 'met' : ''}><span className="goal-box">{met[i] && <Sprite name="check" size={16} />}</span><span>{g.label}<span className="sr">{met[i] ? ', done' : ', not done'}</span></span></li>)}
          </ul>
        </div>
      </div>
      <div className="field">
        <Terminal sim={sim} autoFocus />
        <div className="field-map"><CommitGraph world={sim.world} /><FileLanes world={sim.world} onOpen={sim.edit} /></div>
      </div>
      {sim.editing && <FileEditor key={sim.editing} world={sim.world} path={sim.editing} onSave={t => sim.save(sim.editing!, t)} onClose={() => sim.edit(null)} />}
      {result && !result.closed && <Win id={id} practice={practice} {...result} again={again} onClose={() => setResult({ ...result, closed: true })} />}
    </main>
  );
}

function Win({ id, practice, attempt, before, after, again, onClose }: { id: string; practice: boolean; attempt: Attempt; before: number; after: number; again: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // A short pause lets the last change finish drawing before the window covers it.
  useEffect(() => { const t = setTimeout(() => dialog.current?.showModal(), 1100); return () => clearTimeout(t); }, []);
  const c = CHALLENGES[id];
  const s = challengeScore(id, attempt);
  const level = levelFor(after);
  const zone = zoneById(id);
  const next = zone && ZONES[ZONES.indexOf(zone) + 1];
  const gained = after - before;

  return (
    <dialog ref={dialog} className="window win" aria-labelledby="win-title" onClose={onClose}>
      <Sprite name={practice ? 'merge' : BADGES[c.badge].sprite} size={96} />
      <h2 id="win-title">{id === 'master' ? 'You are a Git master' : 'Challenge complete'}</h2>
      {practice ? <p>You settled a real merge conflict. In the full game you would earn {s.total} XP for that.</p> : (
        <>
          <table className="score"><tbody>
            <tr><td>Challenge</td><td>{s.base}</td></tr>
            {s.noHints && <tr><td>No hints</td><td>×1.5</td></tr>}
            {s.clean && <tr><td>No failed commands</td><td>×1.3</td></tr>}
            {s.badge > 0 && <tr><td>{titleCase(c.badge)} badge</td><td>+{s.badge}</td></tr>}
            <tr><td>Score</td><td>{s.total} XP</td></tr>
          </tbody></table>
          {gained < s.total && <p>{gained ? `${gained} XP better than your last score.` : 'Your earlier score was as good or better, so it stands.'}</p>}
          {level.level > levelFor(before).level && <p><strong>You reached level {level.level}: {level.title}.</strong></p>}
          {zone && gained === s.total && <p>{next ? `The fog lifts over ${next.name}.` : 'Every land is clear. The master trial is open.'}</p>}
        </>
      )}
      <div className="row">
        <Link className="btn" href="/world">{practice ? 'Start from the beginning' : 'See the map'}</Link>
        <button className="btn btn-quiet" onClick={again}>Play again</button>
      </div>
    </dialog>
  );
}
