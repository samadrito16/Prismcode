import { Link } from 'react-router-dom';
import { CodewiseMark } from './CodewiseLogo';

const FOOTER_LINKS = [
  { to: '/problems', label: 'Problems' },
  { to: '/learning-paths', label: 'Learning Paths' },
  { to: '/interview', label: 'Coding Round' },
  { to: '/settings', label: 'Settings' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/terms', label: 'Terms' },
] as const;

export default function Footer() {
  return (
    <footer
      className="mt-16 border-t py-6 text-xs text-muted transition-colors"
      style={{ borderColor: 'var(--ca-border)' }}
      aria-label="Site footer"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <CodewiseMark size={16} className="shrink-0 opacity-85" />
          <span>&copy; 2026 Codewise</span>
        </div>

        <nav aria-label="Footer links" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="transition-colors hover:text-primary"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <span className="inline-flex items-center gap-1">
            <kbd className="ca-kbd">⌘K</kbd>
            <span>Search</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="ca-kbd">⌘⇧A</kbd>
            <span>Codewise AI</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
