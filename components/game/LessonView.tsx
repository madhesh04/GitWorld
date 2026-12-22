'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GraphPlayer } from '@/components/git/GraphPlayer';
import { LESSON_BODY, type Block } from '@/lib/content/lessons';
import { ZONES, type ZoneId } from '@/lib/game/curriculum';
import { isDone, isUnlocked } from '@/lib/game/progress';
import { useGame } from './GameProvider';
import { Locked } from './Locked';
import { Rich } from './Rich';

function Part({ block: b }: { block: Block }) {
  switch (b.type) {
    case 'p': return <p className="rich"><Rich text={b.text} /></p>;
    case 'h': return <h2>{b.text}</h2>;
    case 'note': return <p className="note rich"><Rich text={b.text} /></p>;
    case 'code': return <pre className="code" tabIndex={0}>{b.lines.map((l, i) => l.startsWith('$ ') ? <b key={i}>{l}{'\n'}</b> : <span key={i}>{l}{'\n'}</span>)}</pre>;
    case 'image': return <Image className="lesson-art" src={b.src} alt={b.alt} width={720} height={720} sizes="720px" />;
    case 'play': return <GraphPlayer demo={b.demo} />;
    case 'compare': return <div className="compare">{[['Says nothing', b.bad], ['Tells you why', b.good]].map(([t, l]) => <div key={t as string}><h3>{t}</h3><ul>{(l as string[]).map(x => <li key={x}>{x}</li>)}</ul></div>)}</div>;
  }
}

export function LessonView({ zoneId, lessonId }: { zoneId: ZoneId; lessonId: string }) {
  const router = useRouter();
  const zone = ZONES.find(z => z.id === zoneId)!;
  const at = zone.lessons.findIndex(l => l.id === lessonId), lesson = zone.lessons[at];
  const { progress, ready, finish } = useGame();
  if (!ready) return <div className="loading" aria-busy="true" />;
  if (!isUnlocked(progress, zone.id, lesson.id)) {
    return <Locked title="Not yet" body={isUnlocked(progress, zone.id) ? 'Finish the lesson before this one first.' : 'You have not reached this land.'} href={isUnlocked(progress, zone.id) ? `/zone/${zone.id}` : '/world'} action={isUnlocked(progress, zone.id) ? `Back to ${zone.name}` : 'Back to the map'} />;
  }
  const next = zone.lessons[at + 1];
  const done = isDone(progress, lesson.id);
  const go = () => {
    finish(lesson.id);
    router.push(next ? `/lesson/${zone.id}/${next.id}` : `/challenge/${zone.id}`);
  };
  return (
    <main className="page lesson">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/world">Map</Link><span aria-hidden>/</span><Link href={`/zone/${zone.id}`}>{zone.name}</Link></nav>
      <h1>{lesson.title}</h1>
      <p className="muted">{lesson.sub}. About {lesson.minutes} minutes.</p>
      {LESSON_BODY[lesson.id].map((b, i) => <Part key={i} block={b} />)}
      <div className="window lesson-end">
        <p>{done ? `You earned ${lesson.xp} XP here.` : `Finish to earn ${lesson.xp} XP.`}<br /><span className="muted">{next ? `Next: ${next.title}` : 'Next: the challenge'}</span></p>
        <button className="btn" onClick={go}>{done ? 'Continue' : 'Finish lesson'}</button>
      </div>
    </main>
  );
}
