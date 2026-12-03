import type { AutocompleteStatus } from '../../lib/aiAutocomplete';

export function getAutocompleteStatusLabel(
  status: AutocompleteStatus,
  configured: boolean,
  enabled: boolean,
): string {
  if (!configured) return 'Off';
  if (!enabled) return 'Unavailable';
  switch (status) {
    case 'loading': return 'AI loading';
    case 'ready': return 'Suggestion ready';
    case 'no_suggestion': return 'No suggestion';
    case 'disabled': return 'Unavailable';
    case 'rate_limited': return 'Limit reached';
    case 'unavailable': return 'AI unavailable';
    case 'idle': return 'AI on';
  }
}

export default function AiAutocompleteStatus({
  status,
  configured,
  enabled,
  className = '',
}: {
  status: AutocompleteStatus;
  configured: boolean;
  enabled: boolean;
  className?: string;
}) {
  const label = getAutocompleteStatusLabel(status, configured, enabled);
  const shortLabel = label === 'Suggestion ready' ? 'Ready'
    : label === 'No suggestion' ? 'No AI'
      : label === 'Limit reached' ? 'Limit'
        : label === 'AI unavailable' ? 'Unavailable'
          : label === 'AI loading' ? 'Loading' : label;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-medium text-muted ${className}`}
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
      title={`AI autocomplete: ${label}. Press Alt+\\ for a longer suggestion.`}
      role="status"
      aria-label={label}
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{shortLabel}</span>
    </span>
  );
}
