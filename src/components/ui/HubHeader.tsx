import type { ReactNode } from 'react';

interface HubHeaderProps {
  kicker?: string;
  badge?: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  titleAs?: 'h1' | 'h2';
  borderless?: boolean;
  className?: string;
}

/**
 * Shared studio header for catalog and hub pages, keeping alignment,
 * typographic hierarchy, and hairline dividers uniform across views.
 */
export default function HubHeader({
  kicker,
  badge,
  title,
  description,
  actions,
  titleAs = 'h1',
  borderless = false,
  className = '',
}: HubHeaderProps) {
  const HeadingTag = titleAs;

  return (
    <header
      className={`flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between ${
        borderless ? '' : 'border-b pb-6'
      } ${className}`}
      style={borderless ? undefined : { borderColor: 'var(--ca-border)' }}
    >
      <div className="min-w-0 max-w-2xl space-y-2">
        {(kicker || badge) && (
          <div className="flex flex-wrap items-center gap-2">
            {kicker && <p className="section-kicker">{kicker}</p>}
            {badge}
          </div>
        )}
        <HeadingTag className="page-title mt-0">{title}</HeadingTag>
        {description && (
          <div className="text-sm leading-relaxed text-secondary">{description}</div>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>
      )}
    </header>
  );
}
