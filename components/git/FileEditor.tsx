'use client';
import { useEffect, useRef, useState } from 'react';
import { currentFiles, hasMarkers, type World } from '@/lib/git';

const BLOCK = /^<{7} .*\n([\s\S]*?)^={7}\n([\s\S]*?)^>{7} (.*)\n?/m;

export function FileEditor({ world, path, onSave, onClose }: { world: World; path: string; onSave: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(currentFiles(world)[path] ?? '');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const block = text.match(BLOCK);
  const settle = (pick: string) => setText(text.replace(BLOCK, () => pick));

  return (
    <dialog ref={dialog} className="window editor" onClose={onClose} aria-labelledby="editor-title">
      <h2 id="editor-title">{path}</h2>
      {block && (
        <div className="editor-conflict">
          <p>Both sides changed this part. Keep one, keep both, or edit the text yourself.</p>
          <div className="row">
            <button type="button" className="btn btn-quiet" onClick={() => settle(block[1])}>Keep HEAD</button>
            <button type="button" className="btn btn-quiet" onClick={() => settle(block[2])}>Keep {block[3].split(' ')[0]}</button>
            <button type="button" className="btn btn-quiet" onClick={() => settle(block[1] + block[2])}>Keep both</button>
          </div>
        </div>
      )}
      <textarea value={text} onChange={e => setText(e.target.value)} spellCheck={false} rows={10} aria-label={`Contents of ${path}`} autoFocus />
      {hasMarkers(text) && !block && <p className="editor-warn">Some conflict markers are still here. Remove the lines starting with {'<<<<<<<'}, ======= or {'>>>>>>>'}.</p>}
      <div className="row row-end">
        <button type="button" className="btn btn-quiet" onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="btn" onClick={() => onSave(text)}>Save file</button>
      </div>
    </dialog>
  );
}
