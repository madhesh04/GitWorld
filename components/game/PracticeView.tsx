'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Sprite } from '@/components/art/Sprite';
import { CHECKS, TASKS } from '@/lib/content/practice';
import { ZONES, lessonById } from '@/lib/game/curriculum';
import { dueLessons } from '@/lib/game/progress';
import { CheckBox, TaskBox } from './Exercise';
import { useGame } from './GameProvider';

const SESSION = 5;

export function PracticeView() {
  const { progress, ready, practise } = useGame();
  const [queue, setQueue] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [missed, setMissed] = useState<string[]>([]);
  // Fixed when the page opens, so answering doesn't reshuffle the list.
  useEffect(() => { if (ready && !queue) setQueue(dueLessons(progress).slice(0, SESSION)); }, [ready, queue, progress]);
  const id = queue?.[at];
  const settle = useCallback((ok: boolean) => {
    if (!id) return;
    setResult(ok);
    practise(id, ok);
    if (!ok) setMissed(m => [...m, id]);
  }, [id, practise]);

  if (!queue) return <div className="loading" aria-busy="true" />;
  if (!queue.length) {
    const upcoming = Object.values(progress.review).map(c => c.due).sort()[0];
    return (
      <main className="notice window">
        <Sprite name="book" size={60} />
        <h1>Nothing to practise today</h1>
        <p>{upcoming ? `Your next lesson comes back on ${new Date(`${upcoming}T12:00`).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}.` : 'Finish a lesson and it will return here a day or so later, just before you would forget it.'}</p>
        <Link className="btn" href="/world">Go to the map</Link>
      </main>
    );
  }
  if (!id) return (
    <main className="notice window">
      <Sprite name={missed.length ? 'book' : 'star'} size={60} />
      <h1>{missed.length ? 'Good practice' : 'All remembered'}</h1>
      <p>{missed.length ? `${missed.map(m => lessonById(m)!.title).join(', ')} will come back tomorrow.` : 'Each of these will now wait longer before it returns.'}</p>
      <div className="row"><Link className="btn" href="/world">Go to the map</Link>{dueLessons(progress).length > 0 && <button className="btn btn-quiet" onClick={() => { setQueue(null); setAt(0); setMissed([]); setResult(null); }}>Practise more</button>}</div>
    </main>
  );
  const lesson = lessonById(id)!, zone = ZONES.find(z => z.lessons.includes(lesson))!;
  return (
    <main className="page page-wide">
      <p className="muted">{at + 1} of {queue.length}. Do these from memory. Asking for help is fine: it just brings the lesson back sooner.</p>
      <h1>{lesson.title}</h1>
      <div style={{ marginTop: 20 }}>{TASKS[id] ? <TaskBox key={id} task={TASKS[id]} onDone={settle} /> : <CheckBox key={id} check={CHECKS[id]} onDone={settle} />}</div>
      <div className="row" style={{ marginTop: 20 }}>
        <button className="btn" disabled={result === null} onClick={() => { setAt(at + 1); setResult(null); scrollTo(0, 0); }}>{at + 1 < queue.length ? 'Next' : 'Finish'}</button>
        <Link href={`/lesson/${zone.id}/${id}`}>Read the lesson again</Link>
      </div>
    </main>
  );
}
