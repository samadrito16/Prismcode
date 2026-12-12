import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Code2 } from 'lucide-react';

export function LanguageLogo({ id }: { id: string }) {
  switch (id.toLowerCase()) {
    case 'javascript':
    case 'js':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="javascript">
          <rect width="16" height="16" rx="3" fill="#F7DF1E" />
          <path
            d="M6.8 12.2c0 1-.6 1.5-1.5 1.5-.7 0-1.2-.3-1.4-.9l.8-.5c.1.3.3.5.6.5.3 0 .5-.1.5-.6V7.7h1v4.5zm2.4 1.5c-1 0-1.6-.4-2-1.1l.8-.5c.3.4.6.7 1.2.7.5 0 .8-.2.8-.6 0-.4-.3-.6-.9-.8l-.3-.1c-.9-.4-1.4-.8-1.4-1.8 0-.9.7-1.5 1.7-1.5.7 0 1.3.3 1.7.9l-.8.5c-.2-.3-.5-.5-.9-.5-.4 0-.6.2-.6.5 0 .4.2.5.8.8l.3.1c1 .4 1.6.9 1.6 1.8 0 1-.8 1.6-2 1.6z"
            fill="#111827"
          />
        </svg>
      );
    case 'typescript':
    case 'ts':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="typescript">
          <rect width="16" height="16" rx="3" fill="#3178C6" />
          <path
            d="M8.8 8.7H7.3v4.8H6.2V8.7H4.7V7.8h4.1v.9zm3.4 4.9c-.9 0-1.6-.3-2-.8l.6-.7c.3.4.8.6 1.3.6.5 0 .9-.2.9-.6 0-.4-.3-.5-1-.8l-.4-.2c-.8-.3-1.3-.7-1.3-1.6 0-.9.7-1.5 1.7-1.5.7 0 1.3.2 1.7.6l-.5.7c-.3-.3-.7-.4-1.1-.4-.5 0-.7.2-.7.5s.2.5.9.7l.4.2c.9.3 1.4.8 1.4 1.7 0 1-.8 1.6-1.9 1.6z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'python':
    case 'py':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="python">
          <path
            d="M7.9 1.5c-3 0-2.8 1.3-2.8 1.3v1.4h2.9v.4H3.9S2 4.4 2 7.4c0 3 1.7 2.9 1.7 2.9h1V8.8s-.1-1.7 1.7-1.7h2.8s1.6 0 1.6-1.6V3.1s.2-1.6-2.9-1.6zm-1.6.9a.5.5 0 1 1 0 1 .5.5 0 0 1 0-1z"
            fill="#3776AB"
          />
          <path
            d="M8.1 14.5c3 0 2.8-1.3 2.8-1.3v-1.4H8v-.4h4.1s1.9.2 1.9-2.8c0-3-1.7-2.9-1.7-2.9h-1v1.5s.1 1.7-1.7 1.7H6.8s-1.6 0-1.6 1.6v2.4s-.2 1.6 2.9 1.6zm1.6-.9a.5.5 0 1 1 0-1 .5.5 0 0 1 0 1z"
            fill="#FFD43B"
          />
        </svg>
      );
    case 'java':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="java">
          <path
            d="M6.6 5.6c-.8-.9.4-1.8 1-2.5.4-.5.5-1.1.2-1.6.7.5.8 1.3.3 2-.5.7-1.3 1.3-.9 2.1h-.6zm2-.4c-.4-.6.3-1.2.7-1.7.3-.4.4-.8.1-1.2.5.4.6 1 .2 1.5-.4.5-.9.9-.6 1.4h-.4z"
            fill="#EA2D2E"
          />
          <path
            d="M3.8 7.2h6.8v2.7a3.4 3.4 0 0 1-6.8 0V7.2zm6.8.7h1.1a1.3 1.3 0 0 1 0 2.6h-1.1v-.8h1a.5.5 0 0 0 0-1h-1v-.8z"
            fill="#5382A1"
          />
          <path d="M2.8 13.7h9.2a.6.6 0 0 1 0 1.2H2.8a.6.6 0 0 1 0-1.2z" fill="#EA2D2E" />
        </svg>
      );
    case 'cpp':
    case 'c++':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="cpp">
          <path d="M8 1.2 14 4.6v6.8L8 14.8 2 11.4V4.6L8 1.2z" fill="#00599C" />
          <path
            d="M8.5 9.8a2.3 2.3 0 1 1 0-3.6l-.9.8a1.1 1.1 0 1 0 0 2l.9.8zm2-2.3h.8v-.8h.6v.8h.8v.6h-.8v.8h-.6v-.8h-.8v-.6zm2.6 0h.6v-.8h.6v.8h.6v.6h-.6v.8h-.6v-.8h-.6v-.6z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'c':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="c">
          <path d="M8 1.2 14 4.6v6.8L8 14.8 2 11.4V4.6L8 1.2z" fill="#283593" />
          <path d="M10.4 10.2a3.1 3.1 0 1 1 0-4.4l-1.1 1a1.7 1.7 0 1 0 0 2.4l1.1 1z" fill="#FFFFFF" />
        </svg>
      );
    case 'go':
    case 'golang':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="go">
          <rect width="16" height="16" rx="3" fill="#00ADD8" />
          <path
            d="M4.8 10.8c-1.5 0-2.5-1.1-2.5-2.8 0-1.7 1-2.8 2.6-2.8 1 0 1.8.4 2.2 1.2l-1 .6c-.2-.4-.6-.7-1.2-.7-.9 0-1.4.7-1.4 1.7s.5 1.7 1.4 1.7c.7 0 1.1-.4 1.2-.9H4.9V7.8h2.4v.6c0 1.5-.9 2.4-2.5 2.4zm6.4 0c-1.6 0-2.6-1.1-2.6-2.8s1-2.8 2.6-2.8 2.6 1.1 2.6 2.8-1 2.8-2.6 2.8zm0-1.1c.9 0 1.4-.7 1.4-1.7s-.5-1.7-1.4-1.7-1.4.7-1.4 1.7.5 1.7 1.4 1.7z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'rust':
    case 'rs':
      return (
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true" data-lang-logo="rust">
          <circle cx="8" cy="8" r="6.3" fill="none" stroke="#CE422B" strokeWidth="1.6" strokeDasharray="1.8 1.2" />
          <circle cx="8" cy="8" r="4.6" fill="#CE422B" />
          <path
            d="M5.7 10.7V5.3h2.7c1 0 1.7.6 1.7 1.6 0 .8-.5 1.3-1.2 1.5l1.3 2.3H9l-1.2-2.1h-.9v2.1H5.7zm1.2-3.1h1.3c.4 0 .7-.2.7-.6s-.3-.6-.7-.6H6.9v1.2z"
            fill="#FFFFFF"
          />
        </svg>
      );
    default:
      return <Code2 size={15} strokeWidth={1.5} className="shrink-0 text-muted" aria-hidden="true" />;
  }
}

export interface LanguageSelectOption<T extends string = string> {
  id: T;
  label: string;
  dotClass?: string;
  hint?: string;
}

interface LanguageSelectProps<T extends string = string> {
  value: T;
  options: readonly LanguageSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  align?: 'start' | 'end';
  className?: string;
}

/**
 * Theme-matched custom language dropdown replacing native <select> popups.
 */
export function LanguageSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel = 'Choose programming language',
  align = 'end',
  className = '',
}: LanguageSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((option) => option.id === value))
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const selected = options.find((option) => option.id === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const selectedIndex = options.findIndex((option) => option.id === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);

    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleWindowKeyDown);
    };
  }, [open, options, value]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
  }, [open]);

  function commitSelection(nextValue: T) {
    setOpen(false);
    if (nextValue !== value) {
      onChange(nextValue);
    }
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleListKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) commitSelection(option.id);
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const char = event.key.toLowerCase();
      const match = options.findIndex((option) => option.label.toLowerCase().startsWith(char));
      if (match >= 0) setActiveIndex(match);
    }
  }

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className="apple-press inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium text-primary transition-colors hover:border-[var(--ca-accent-solid)] focus-visible:outline-2"
        style={{
          borderColor: open ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
          background: 'var(--ca-surface)',
        }}
      >
        {selected && <LanguageLogo id={selected.id} />}
        <span className="truncate max-w-[116px]">{selected?.label}</span>
        <ChevronDown
          size={13}
          strokeWidth={1.75}
          className={`shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          tabIndex={-1}
          aria-label={ariaLabel}
          aria-activedescendant={`${listboxId}-opt-${options[activeIndex]?.id}`}
          onKeyDown={handleListKeyDown}
          style={{
            transformOrigin: align === 'end' ? 'top right' : 'top left',
          }}
          className={`apple-glass-popover absolute top-full z-[70] mt-1.5 min-w-[184px] max-h-72 overflow-y-auto rounded-xl p-1.5 outline-none ${
            align === 'end' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((option, index) => {
            const isSelected = option.id === value;
            const isActive = index === activeIndex;
            return (
              <li
                key={option.id}
                id={`${listboxId}-opt-${option.id}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commitSelection(option.id)}
                className={`apple-press flex cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  isSelected
                    ? 'bg-[var(--ca-surface-muted)] font-semibold text-primary'
                    : isActive
                    ? 'bg-[var(--ca-surface-muted)]/70 font-medium text-primary'
                    : 'font-medium text-secondary hover:text-primary'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <LanguageLogo id={option.id} />
                  <span className="truncate">{option.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {option.hint && (
                    <span className="font-mono text-xs text-muted">{option.hint}</span>
                  )}
                  {isSelected && (
                    <Check size={13} strokeWidth={2} className="text-primary" aria-hidden="true" />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
