'use client';
import Link from 'next/link';
import { Scene } from '@/components/art/Scene';
import { Sprite, type SpriteName } from '@/components/art/Sprite';
import { CHALLENGES } from '@/lib/game/challenges';
import { ZONES, challengeItem, type ZoneId } from '@/lib/game/curriculum';
import { isDone, isUnlocked, isZoneClear } from '@/lib/game/progress';
import { useGame } from './GameProvider';
import { Locked } from './Locked';

export function ZoneView({ id }: { id: ZoneId }) {
  const { progress, ready } = useGame();
  const at = ZONES.findIndex(z => z.id === id), zone = ZONES[at];
  if (!ready) return <div className="loading" aria-busy="true" />;
  if (!isUnlocked(progress, zone.id)) {
    return <Locked title={`${zone.name} is still in fog`} body={`Clear ${ZONES[at - 1].name} to open the road here.`} href="/world" action="Back to the map" />;
  }
  const challenge = CHALLENGES[zone.id];
  const next = zone.lessons.find(l => !isDone(progress, l.id));
  const rows = [
    ...zone.lessons.map(l => ({ id: l.id, href: `/lesson/${zone.id}/${l.id}`, title: l.title, sub: l.sub, xp: `${l.xp} XP`, open: isUnlocked(progress, zone.id, l.id), art: 'book' as SpriteName })),
    { id: challengeItem(zone.id), href: `/challenge/${zone.id}`, title: `Challenge: ${challenge.title}`, sub: 'Use what you learned. Any route that works counts.', xp: `from ${challenge.xp} XP`, open: isUnlocked(progress, zone.id, 'challenge'), art: zone.id as SpriteName },
  ];
  const nextId = next?.id ?? challengeItem(zone.id);
  const following = ZONES[at + 1];

  return (
    <>
      <Scene zone={zone.id}><h1>{zone.name}</h1><p>{zone.desc}</p></Scene>
      <main className="page">
        <nav className="crumbs"><Link href="/world">Back to the map</Link></nav>
        {isZoneClear(progress, zone.id) && (
          <div className="note row" style={{ justifyContent: 'space-between' }}>
            <span>You cleared {zone.name}.</span>
            <Link href={following ? `/zone/${following.id}` : '/world'}>{following ? `Go to ${following.name}` : 'See the map'}</Link>
          </div>
        )}
        <ol className="quests">
          {rows.map(r => {
            const done = isDone(progress, r.id);
            const inside = (
              <>
                <Sprite name={done ? 'check' : r.open ? r.art : 'lock'} size={42} />
                <div><h3>{r.title}</h3><p>{r.sub}</p></div>
                <div className="quest-xp"><b>{done ? `${progress.scores[r.id]} XP` : r.xp}</b>{done ? 'earned' : r.open ? 'open' : 'locked'}</div>
              </>
            );
            return <li key={r.id}>{r.open ? <Link href={r.href} className={`quest ${done ? 'is-done' : r.id === nextId ? 'is-next' : ''}`}>{inside}</Link> : <div className="quest is-locked">{inside}</div>}</li>;
          })}
        </ol>
      </main>
    </>
  );
}
