import { Fragment } from 'react';

/** Renders `code`, **bold** and [links](https://...) inside a line of text. */
export function Rich({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https:[^)]+\))/).map((s, i) => {
    if (s.startsWith('`')) return <code key={i}>{s.slice(1, -1)}</code>;
    if (s.startsWith('**')) return <strong key={i}>{s.slice(2, -2)}</strong>;
    const link = s.match(/^\[([^\]]+)\]\((https:[^)]+)\)$/);
    if (link) return <a key={i} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>;
    return <Fragment key={i}>{s}</Fragment>;
  })}</>;
}
