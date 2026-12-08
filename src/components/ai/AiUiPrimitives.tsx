import type { ReactNode } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { ThinkingOrb, type OrbState } from 'thinking-orbs';

export function AiHeaderIcon({
  children,
  active = false,
}: {
  children: ReactNode;
  active?: boolean;
}) {
  return (
    <span
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-secondary"
      style={{
        borderColor: 'var(--ca-border)',
        background: 'var(--ca-surface)',
      }}
    >
      {children}
      {active && (
        <span
          className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--ca-surface)]"
          aria-hidden="true"
        />
      )}
    </span>
  );
}

export function AiCloseButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="apple-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-secondary transition-colors hover:bg-[var(--ca-surface-muted)] hover:text-primary"
      style={{
        borderColor: 'var(--ca-border)',
        background: 'var(--ca-surface-muted)',
      }}
    >
      {children ?? <X size={16} strokeWidth={1.5} />}
    </button>
  );
}

export function AiCreditsPill({
  remaining,
  limit,
  label,
}: {
  remaining?: number;
  limit?: number;
  label?: string;
}) {
  const text =
    label ??
    (remaining !== undefined && limit !== undefined
      ? `${remaining} / ${limit} credits`
      : remaining !== undefined
      ? `${remaining} credits`
      : '');
  if (!text) return null;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium text-secondary tabular-nums"
      style={{
        borderColor: 'var(--ca-border)',
        background: 'var(--ca-surface-muted)',
      }}
    >
      {text}
    </span>
  );
}

export function AiThinkingIndicator({
  label,
  state = 'working',
}: {
  label: string;
  state?: OrbState;
}) {
  return (
    <div
      role="status"
      className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium text-secondary"
      style={{
        borderColor: 'var(--ca-border)',
        background: 'var(--ca-surface-muted)',
      }}
    >
      <ThinkingOrb state={state} size={20} theme="auto" aria-hidden="true" className="shrink-0" />
      <span>{label}</span>
    </div>
  );
}

export function AiStreamingBadge({
  label = 'Generating…',
  state = 'composing',
}: {
  label?: string;
  state?: OrbState;
} = {}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted" role="status">
      <ThinkingOrb state={state} size={20} theme="auto" aria-hidden="true" className="shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function AiMaskedNotice() {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ca-surface-muted)] px-2 py-1 text-xs text-muted">
      <ShieldCheck size={14} strokeWidth={1.5} className="shrink-0" />
      <span>Sensitive data was masked before sending</span>
    </p>
  );
}

export function AiPlanBadge({ plan, label }: { plan?: string; label?: string }) {
  const text = label ?? (plan === 'premium' ? 'Premium' : plan === 'pro' ? 'Pro' : undefined);
  if (!text) return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium text-primary"
      style={{
        borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 32%, var(--ca-border))',
        background: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
      }}
    >
      {text}
    </span>
  );
}

export function AiWaveformMeter({ active, label }: { active: boolean; label?: string }) {
  const heights = [10, 16, 12, 18, 11];
  const delays = ['0ms', '140ms', '280ms', '90ms', '220ms'];
  return (
    <span className="inline-flex items-center gap-1" aria-label={label ?? (active ? 'Audio active' : 'Audio idle')}>
      {heights.map((height, index) => (
        <span
          key={index}
          className={active ? 'ai-waveform-bar' : 'w-0.5 rounded-full bg-[var(--ca-text-muted)] opacity-45'}
          style={{
            height: `${height}px`,
            animationDelay: active ? delays[index] : undefined,
          }}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
