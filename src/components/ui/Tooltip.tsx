import { useEffect, useRef, useState, type ReactNode } from 'react';

interface TooltipProps {
  content: string;
  shortcut?: string;
  align?: 'center' | 'start' | 'end';
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

const WARM_WINDOW_MS = 350;
let activeTooltipCount = 0;
let lastTooltipClosedAt = 0;

export function resetTooltipWarmWindow() {
  activeTooltipCount = 0;
  lastTooltipClosedAt = 0;
}

/**
 * Lightweight hover and keyboard-focus tooltip rendered below the trigger
 * so toolbar controls near the top edge of the workspace are never clipped.
 * Subsequent tooltips hovered within the warm window open immediately.
 */
export default function Tooltip({
  content,
  shortcut,
  align = 'center',
  disabled = false,
  className = '',
  children,
}: TooltipProps) {
  const [instant, setInstant] = useState(false);
  const openRef = useRef(false);

  function markOpen() {
    if (disabled || openRef.current) return;
    const isWarm = activeTooltipCount > 0 || (lastTooltipClosedAt > 0 && Date.now() - lastTooltipClosedAt <= WARM_WINDOW_MS);
    setInstant(isWarm);
    openRef.current = true;
    activeTooltipCount += 1;
  }

  function markClosed() {
    if (!openRef.current) return;
    openRef.current = false;
    activeTooltipCount = Math.max(0, activeTooltipCount - 1);
    lastTooltipClosedAt = Date.now();
    setInstant(false);
  }

  useEffect(() => {
    if (disabled) markClosed();
  }, [disabled]);

  useEffect(() => () => markClosed(), []);

  return (
    <span
      className={`ca-tooltip-wrap ${className}`.trim()}
      data-tooltip-disabled={disabled ? 'true' : undefined}
      data-instant={instant ? 'true' : undefined}
      onPointerEnter={markOpen}
      onPointerLeave={markClosed}
      onFocus={markOpen}
      onBlur={markClosed}
    >
      {children}
      <span
        aria-hidden="true"
        className={`ca-tooltip ca-tooltip-${align}`}
      >
        <span>{content}</span>
        {shortcut && <kbd className="ca-tooltip-kbd">{shortcut}</kbd>}
      </span>
    </span>
  );
}
