import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmDialog from './ConfirmDialog';
import EmptyState from './EmptyState';
import { CardSkeleton, EditorLoadingSkeleton } from './LoadingSkeleton';
import Tooltip, { resetTooltipWarmWindow } from './Tooltip';

describe('Phase 1 UI Primitives', () => {
  beforeEach(() => {
    resetTooltipWarmWindow();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders ConfirmDialog without hardcoded indigo classes and wires actions + Escape', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Reset starter code"
        description="This restores the initial template."
        tone="primary"
        confirmLabel="Reset"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Reset starter code' });
    expect(dialog.innerHTML).not.toContain('indigo-');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('marks subsequent Tooltips with data-instant within the warm window', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));

    const { container } = render(
      <div>
        <Tooltip content="Run code" shortcut="⌘↵">
          <button type="button">Run</button>
        </Tooltip>
        <Tooltip content="Submit solution" shortcut="⌘⇧↵">
          <button type="button">Submit</button>
        </Tooltip>
      </div>,
    );

    const wraps = container.querySelectorAll('.ca-tooltip-wrap');
    expect(wraps).toHaveLength(2);

    fireEvent.pointerEnter(wraps[0]);
    expect(wraps[0].getAttribute('data-instant')).toBeNull();

    fireEvent.pointerLeave(wraps[0]);
    vi.advanceTimersByTime(100);
    fireEvent.pointerEnter(wraps[1]);
    expect(wraps[1].getAttribute('data-instant')).toBe('true');

    fireEvent.pointerLeave(wraps[1]);
    vi.advanceTimersByTime(500);
    fireEvent.pointerEnter(wraps[0]);
    expect(wraps[0].getAttribute('data-instant')).toBeNull();
  });

  it('renders LoadingSkeleton and EmptyState accessible status regions', () => {
    render(
      <div>
        <CardSkeleton rows={2} />
        <EditorLoadingSkeleton />
        <EmptyState
          icon={<span>*</span>}
          title="No submissions yet"
          description="Run your solution to see test output."
        />
      </div>,
    );

    expect(screen.getByRole('status', { name: 'Loading content' })).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Loading code editor' })).toBeTruthy();
    expect(screen.getByText('No submissions yet')).toBeTruthy();
  });
});
