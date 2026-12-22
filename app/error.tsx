'use client';
import { useEffect } from 'react';
import { Sprite } from '@/components/art/Sprite';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="notice window">
      <Sprite name="forge" size={60} />
      <h1>Something broke on this page</h1>
      <p>Your progress is saved. Try the page again, and if it keeps happening, <a href="https://github.com/madhesh04/GitWorld/issues">tell us what you were doing</a>.</p>
      <div className="row"><button className="btn" onClick={reset}>Try again</button><a className="btn btn-quiet" href="/world">Go to the map</a></div>
    </main>
  );
}
