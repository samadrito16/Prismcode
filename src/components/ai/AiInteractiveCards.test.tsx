import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiInteractiveCards } from './AiInteractiveCards';

describe('AiInteractiveCards', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders counterexample, trace jump, complexity, and verified diff cards with interactive callbacks', () => {
    const onLoadCounterexample = vi.fn();
    const onJumpToTraceStep = vi.fn();
    const onApplyCode = vi.fn();
    const onUndoCode = vi.fn();

    render(
      <AiInteractiveCards
        language="python"
        sourceCode={'def solve(x):\n    return x - 1'}
        verifiedCode={'def solve(x):\n    return x + 1'}
        canApplyCode
        canUndoCode
        insights={{
          counterexample: {
            input: '[0]',
            expected: '1',
            actual: '-1',
            reason: 'Zero boundary produces negative output.',
            verified: true,
            dryRunRows: [{ step: 'Line 2', state: 'x = 0 -> -1' }],
          },
          traceMarkers: [{ stepIndex: 3, line: 2, label: 'Step 4 · Line 2' }],
          complexityComparison: { userBigO: 'O(n^2)', targetBigO: 'O(n)', summary: 'Linear hash map' },
        }}
        onLoadCounterexample={onLoadCounterexample}
        onJumpToTraceStep={onJumpToTraceStep}
        onApplyCode={onApplyCode}
        onUndoCode={onUndoCode}
      />,
    );

    expect(screen.getByTestId('ai-counterexample-card')).toBeTruthy();
    expect(screen.getByTestId('ai-trace-jump-card')).toBeTruthy();
    expect(screen.getByTestId('ai-complexity-card')).toBeTruthy();
    expect(screen.getByTestId('ai-inline-diff-card')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Trace this input/i }));
    expect(onLoadCounterexample).toHaveBeenCalledWith('[0]', '1', true);

    fireEvent.click(screen.getByRole('button', { name: 'Step 4 · Line 2' }));
    expect(onJumpToTraceStep).toHaveBeenCalledWith(3, 2);

    fireEvent.click(screen.getByRole('button', { name: /Apply fix/i }));
    expect(onApplyCode).toHaveBeenCalledWith('def solve(x):\n    return x + 1');

    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(onUndoCode).toHaveBeenCalledOnce();
  });
});
