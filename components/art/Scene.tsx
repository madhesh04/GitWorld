'use client';
import { useEffect, useRef } from 'react';
import type { ZoneId } from '@/lib/game/curriculum';
import { drawStrip } from './scenery';

/** A strip of one land across the top of a page, with its title in a window. */
export function Scene({ zone, children, height = 64 }: { zone: ZoneId; children?: React.ReactNode; height?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const draw = () => {
      const w = Math.ceil(Math.max(innerWidth, 320) / 3);
      if (el.width === w) return;
      el.width = w; el.height = height;
      drawStrip(el.getContext('2d')!, zone, w, height);
    };
    draw();
    addEventListener('resize', draw);
    return () => removeEventListener('resize', draw);
  }, [zone, height]);
  return <header className="scene"><canvas ref={canvas} width={1} height={height} aria-hidden />{children && <div className="scene-title"><div className="window">{children}</div></div>}</header>;
}
