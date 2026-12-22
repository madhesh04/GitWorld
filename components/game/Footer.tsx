import Link from 'next/link';

export function Footer() {
  return (
    <footer className="footer">
      <Link href="/sandbox">Sandbox</Link>
      <Link href="/privacy">Privacy</Link>
      <a href="https://github.com/madhesh04/GitWorld">Source code</a>
      <a href="https://github.com/madhesh04/GitWorld/issues">Report a problem</a>
    </footer>
  );
}
