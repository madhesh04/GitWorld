'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { BADGES, Sprite, titleCase } from '@/components/art/Sprite';
import { ALL_ITEMS, ZONES } from '@/lib/game/curriculum';
import { levelFor } from '@/lib/game/levels';
import { isZoneClear, totalXp } from '@/lib/game/progress';
import { Footer } from './Footer';
import { canSignIn, useGame } from './GameProvider';

const SITE = 'https://gitnexa.vercel.app';
const SAVE_TEXT = { guest: 'Saved in this browser only', saving: 'Saving to your account', saved: 'Saved to your account', failed: 'Not saved to your account yet' };

export function ProfileView() {
  const { progress, account, save, ready, signIn, signOut, resetGuest, deleteAccount } = useGame();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!ready) return <div className="loading" aria-busy="true" />;
  const xp = totalXp(progress), level = levelFor(xp);
  const done = ALL_ITEMS.filter(i => Object.hasOwn(progress.scores, i)).length;
  const badges = Object.entries(BADGES).map(([id, b]) => ({ id, ...b, on: progress.badges.includes(id) }));
  const earned = badges.filter(b => b.on).length;

  const share = async () => {
    const text = `I finished GitWorld: every lesson and challenge, level ${level.level}, ${earned} of ${badges.length} badges.\n${SITE}`;
    try { await navigator.clipboard.writeText(text); setMessage('Your summary is copied. Paste it into the LinkedIn post.'); } catch { setMessage(`Copy this into your post: ${text}`); }
    open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(SITE)}`, '_blank', 'noopener');
  };

  return (
    <main className="page">
      <section className="window me">
        {account?.avatar ? <Image src={account.avatar} alt="" width={84} height={84} unoptimized /> : <Sprite name="traveler" size={84} />}
        <div>
          <h1>{account?.name ?? 'Guest traveler'}</h1>
          {account?.username && <p className="muted">@{account.username}</p>}
          <div className="meter"><i style={{ width: `${level.progress * 100}%` }} /></div>
          <p>Level {level.level}, {level.title}. {level.next ? `${(level.next.xp - xp).toLocaleString('en')} XP to level ${level.next.level}.` : 'The highest level.'}</p>
          <p className="muted">{SAVE_TEXT[save]}</p>
        </div>
        {canSignIn && (account ? <button className="btn btn-quiet" onClick={() => void signOut()}>Sign out</button> : <button className="btn" onClick={async () => setMessage(await signIn())}>Sign in with GitHub</button>)}
      </section>
      {message && <p className="note" role="status" style={{ marginTop: 20 }}>{message}</p>}
      <dl className="stats">
        <div><dt>Total XP</dt><dd>{xp.toLocaleString('en')}</dd></div>
        <div><dt>Completed</dt><dd>{done} of {ALL_ITEMS.length}</dd></div>
        <div><dt>Lands cleared</dt><dd>{ZONES.filter(z => isZoneClear(progress, z.id)).length} of {ZONES.length}</dd></div>
        <div><dt>Day streak</dt><dd>{progress.streakDays}</dd></div>
      </dl>
      {done === ALL_ITEMS.length && <div className="window lesson-end"><p>You have finished everything in GitWorld.</p><button className="btn" onClick={share}>Share on LinkedIn</button></div>}
      <h2 style={{ marginTop: 40 }}>Badges, {earned} of {badges.length}</h2>
      <ul className="badges">
        {badges.map(b => <li key={b.id} className={b.on ? '' : 'off'}><Sprite name={b.sprite} size={44} /><div><b>{titleCase(b.id)}</b><span>{b.on ? 'Earned' : b.how}</span></div></li>)}
      </ul>
      <h2>Your data</h2>
      <p className="muted" style={{ marginTop: 8 }}>{account ? 'Deleting removes your save and your GitWorld account for good. Your GitHub account is not affected.' : 'Your progress lives only in this browser. Starting over clears it for good.'} <Link href="/privacy">What GitWorld stores</Link></p>
      <div className="row" style={{ marginTop: 16 }}>
        {!asking ? <button className="btn btn-quiet" onClick={() => setAsking(true)}>{account ? 'Delete my account' : 'Start over'}</button> : (
          <>
            <button className="btn btn-danger" disabled={busy} onClick={async () => {
              if (!account) { resetGuest(); setMessage('Your progress was cleared.'); setAsking(false); return; }
              setBusy(true);
              setMessage(await deleteAccount() ?? 'Your account and save were deleted.');
              setBusy(false); setAsking(false);
            }}>{account ? 'Yes, delete everything' : 'Yes, clear my progress'}</button>
            <button className="btn btn-quiet" disabled={busy} onClick={() => setAsking(false)}>Keep it</button>
          </>
        )}
      </div>
      <Footer />
    </main>
  );
}
