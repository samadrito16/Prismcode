import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';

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
        {selected?.dotClass && (
          <span className={`h-2 w-2 shrink-0 rounded-full ${selected.dotClass}`} aria-hidden="true" />
        )}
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
                  {option.dotClass && (
                    <span className={`h-2 w-2 shrink-0 rounded-full ${option.dotClass}`} aria-hidden="true" />
                  )}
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
