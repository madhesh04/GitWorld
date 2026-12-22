'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Sprite } from '@/components/art/Sprite';
import { drawMap, mapGeometry, type MapGeometry } from '@/components/art/scenery';
import { ZONES } from '@/lib/game/curriculum';
import { isDone, isUnlocked, isZoneClear } from '@/lib/game/progress';
import { useGame } from './GameProvider';

export function WorldMap() {
  const { progress, ready } = useGame();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [geo, setGeo] = useState<MapGeometry | null>(null);
  const open = ZONES.filter(z => isUnlocked(progress, z.id)).length;
  const master = isUnlocked(progress, 'master');
  const next = ZONES.find(z => !isZoneClear(progress, z.id));
  const won = isDone(progress, 'challenge-master');

  useEffect(() => {
    const size = () => {
      const w = document.documentElement.clientWidth;
      const scale = w > 1500 ? 5 : w > 700 ? 4 : 3;
      setGeo(g => { const lw = Math.ceil(w / scale); return g?.w === lw ? g : mapGeometry(lw); });
    };
    size();
    addEventListener('resize', size);
    return () => removeEventListener('resize', size);
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !geo || !ready) return;
    el.width = geo.w; el.height = geo.h;
    drawMap(el.getContext('2d')!, geo, open);
  }, [geo, open, ready]);

  // Arrive at the land in play rather than at the top of the island.
  const arrived = useRef(false);
  useEffect(() => {
    if (!geo || !ready || arrived.current) return;
    arrived.current = true;
    if (open > 1) document.getElementById(`stop-${next?.id ?? 'master'}`)?.scrollIntoView({ block: 'center' });
  }, [geo, ready, open, next]);

  if (!geo || !ready) return <main className="map loading" aria-busy="true"><h1 className="sr">World map</h1></main>;
  const place = (i: number) => ({ left: `${(geo.stops[i].x / geo.w) * 100}%`, top: `${(geo.stops[i].y / geo.h) * 100}%` });

  return (
    <main>
      <h1 className="sr">World map</h1>
      <div className="map">
        <canvas ref={canvas} aria-hidden style={{ aspectRatio: `${geo.w} / ${geo.h}` }} />
        <ol>
          {ZONES.map((z, i) => {
            const unlocked = isUnlocked(progress, z.id), clear = isZoneClear(progress, z.id), here = next?.id === z.id;
            const done = z.lessons.filter(l => isDone(progress, l.id)).length;
            const inside = (
              <>
                {here && <span className="map-you"><Sprite name="traveler" size={44} /></span>}
                <span className="map-pin"><Sprite name={unlocked ? z.id : 'lock'} size={unlocked ? 48 : 36} /></span>
                <span className="map-sign"><b>{z.name}</b>{clear ? 'Cleared' : unlocked ? done === z.lessons.length ? 'Challenge open' : `${done} of ${z.lessons.length} lessons` : `Clear ${ZONES[i - 1].name} first`}</span>
              </>
            );
            const cls = `map-stop ${clear ? 'is-clear' : here ? 'is-next' : unlocked ? '' : 'is-locked'}`;
            return <li key={z.id}>{unlocked ? <Link href={`/zone/${z.id}`} id={`stop-${z.id}`} className={cls} style={place(i)}>{inside}</Link> : <span id={`stop-${z.id}`} className={cls} style={place(i)}>{inside}</span>}</li>;
          })}
          <li>{master
            ? <Link href="/challenge/master" id="stop-master" className={`map-stop ${won ? 'is-clear' : 'is-next'}`} style={place(ZONES.length)}>{!won && <span className="map-you"><Sprite name="traveler" size={44} /></span>}<span className="map-pin"><Sprite name="master" size={48} /></span><span className="map-sign"><b>Master trial</b>{won ? 'Won' : 'The last challenge'}</span></Link>
            : <span className="map-stop is-locked" style={place(ZONES.length)}><span className="map-pin"><Sprite name="lock" size={36} /></span></span>}</li>
        </ol>
      </div>
      {!Object.keys(progress.scores).length && (
        <aside className="window map-guide">
          <Sprite name="traveler" size={44} />
          <p>Welcome, traveler. Fog covers the lands you have not reached. Clear Init Valley to push it back.</p>
          <Link className="btn" href="/lesson/init/install-git">First lesson</Link>
        </aside>
      )}
    </main>
  );
}
