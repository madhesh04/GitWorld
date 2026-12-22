import Link from 'next/link';
import { Sprite } from '@/components/art/Sprite';

export function Locked({ title, body, href, action }: { title: string; body: string; href: string; action: string }) {
  return (
    <main className="notice window">
      <Sprite name="lock" size={60} />
      <h1>{title}</h1>
      <p>{body}</p>
      <Link className="btn" href={href}>{action}</Link>
    </main>
  );
}
