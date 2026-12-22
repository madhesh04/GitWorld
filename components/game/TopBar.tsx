'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sprite } from '@/components/art/Sprite';
import { levelFor } from '@/lib/game/levels';
import { dueLessons, totalXp } from '@/lib/game/progress';
import { useGame } from './GameProvider';

export function TopBar() {
  const { progress, account, save, retrySave } = useGame();
  const xp = totalXp(progress);
  const due = dueLessons(progress).length;
  const path = usePathname();
  const at = (p: string) => (path === p ? 'page' as const : undefined);
  const level = levelFor(xp);
  return (
    <>
      <nav className="bar" aria-label="Main">
        <Link href="/world" className="brand">GitWorld</Link>
        <div className="bar-links">
          <Link href="/practice" aria-current={at('/practice')}>Practice{due > 0 && <b><span className="sr">, </span>{due > 9 ? '9+' : due}<span className="sr"> due</span></b>}</Link>
          <Link href="/sandbox" aria-current={at('/sandbox')}>Sandbox</Link>
        </div>
        <div className="bar-level">
          <span>Level {level.level}</span>
          <div className="meter" role="progressbar" aria-label="Progress to the next level" aria-valuenow={Math.round(level.progress * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${level.progress * 100}%` }} /></div>
          <span className="bar-xp muted">{xp.toLocaleString('en')} XP</span>
        </div>
        {progress.streakDays > 1 && <span className="bar-streak" title={`${progress.streakDays} days in a row`}><Sprite name="forge" size={20} />{progress.streakDays}<span className="sr"> day streak</span></span>}
        <Link href="/profile" className="bar-me" aria-label="Your profile">
          {account?.avatar ? <Image src={account.avatar} alt="" width={30} height={30} unoptimized /> : <Sprite name="traveler" size={30} />}
          <span>{account?.name ?? 'Guest'}</span>
        </Link>
      </nav>
      {save === 'failed' && <div className="alert" role="alert">Your progress is safe in this browser but has not reached your account. <button className="link" onClick={retrySave}>Try again</button></div>}
    </>
  );
}
