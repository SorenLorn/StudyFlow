import Link from 'next/link';

export function Wordmark() {
  return (
    <Link href="/workspaces" className="sf-wordmark" aria-label="StudyFlow — go to workspaces">
      Study<span className="sf-mark">Flow</span>
    </Link>
  );
}
