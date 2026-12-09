/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EditorSettingsPopover from './EditorSettingsPopover';
import { VisualScrubber } from './scrubber/VisualScrubber';
import { VisualMemoryHeap } from './scrubber/VisualMemoryHeap';
import TimeAllocationChart from './interview/TimeAllocationChart';
import QuestionPalette from './placement/QuestionPalette';
import type { EditorPreferences } from '../hooks/useEditorPreferences';
import type { TraceStep } from '../types/scrubber';
import type { AssessmentSection } from '../types/placement';

afterEach(() => {
  cleanup();
});

describe('Phase 5 — IDE & Studio Workspaces', () => {
  it('opens EditorSettingsPopover glass panel, updates font/tab/wrap preferences, and closes on Escape', () => {
    const updatePreference = vi.fn();
    const resetPreferences = vi.fn();
    const prefs: EditorPreferences = {
      fontSize: 14,
      tabSize: 2,
      lineNumbers: 'on',
      wordWrap: 'off',
      minimap: false,
      aiAutocomplete: true,
    };

    render(
      <EditorSettingsPopover
        preferences={prefs}
        updatePreference={updatePreference}
        resetPreferences={resetPreferences}
        isDefault={false}
      />
    );

    const trigger = screen.getByRole('button', { name: 'Editor settings' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Editor settings' });
    expect(dialog.className).toContain('apple-glass-popover');

    fireEvent.click(screen.getByRole('button', { name: 'Increase font size' }));
    expect(updatePreference).toHaveBeenCalledWith('fontSize', 15);

    fireEvent.click(screen.getByRole('button', { name: '4 spaces' }));
    expect(updatePreference).toHaveBeenCalledWith('tabSize', 4);

    fireEvent.click(screen.getByRole('switch', { name: 'Toggle word wrap' }));
    expect(updatePreference).toHaveBeenCalledWith('wordWrap', 'on');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('renders VisualScrubber without hardcoded indigo classes and fires playback callbacks', () => {
    const step: TraceStep = {
      stepNumber: 2,
      event: 'line',
      line: 4,
      funcName: 'twoSum',
      callStack: [],
      variables: {},
      heap: {},
      pointers: [],
      stdout: '',
    };
    const onStepForward = vi.fn();
    const onStepBackward = vi.fn();
    const onSetPlaybackSpeed = vi.fn();

    const { container } = render(
      <VisualScrubber
        currentIndex={1}
        totalSteps={5}
        currentStep={step}
        isPlaying={false}
        playbackSpeed={1}
        canStepForward={true}
        canStepBackward={true}
        onStepForward={onStepForward}
        onStepBackward={onStepBackward}
        onGoToStart={vi.fn()}
        onGoToEnd={vi.fn()}
        onSeek={vi.fn()}
        onTogglePlay={vi.fn()}
        onSetPlaybackSpeed={onSetPlaybackSpeed}
      />
    );

    expect(container.innerHTML).not.toContain('indigo-');
    expect(screen.getByText('Step 2 of 5')).toBeTruthy();
    expect(screen.getByText('Line 4')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '2x' }));
    expect(onSetPlaybackSpeed).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(onStepForward).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /prev/i }));
    expect(onStepBackward).toHaveBeenCalledTimes(1);
  });

  it('renders VisualMemoryHeap pointer tags, highlighted cells, and scalars cleanly', () => {
    const step: TraceStep = {
      stepNumber: 1,
      event: 'line',
      line: 3,
      funcName: 'twoSum',
      callStack: [],
      variables: {
        target: { type: 'int', value: 9 },
        nums: { type: 'ref', refId: 'list-1', preview: '[2, 7]' },
      },
      heap: {
        'list-1': {
          id: 'list-1',
          type: 'list',
          length: 2,
          items: [
            { type: 'int', value: 2 },
            { type: 'int', value: 7 },
          ],
        },
      },
      pointers: [{ name: 'i', targetHeapId: 'list-1', index: 0 }],
      returnValue: { type: 'str', value: '[0, 1]' },
      stdout: '',
    };

    const { container } = render(<VisualMemoryHeap currentStep={step} />);
    expect(container.innerHTML).not.toMatch(/indigo-|purple-|cyan-|fuchsia-/);
    expect(screen.getByText('Return Value:')).toBeTruthy();
    expect(screen.getByText('target (int)')).toBeTruthy();
    expect(screen.getByText('i')).toBeTruthy();
  });

  it('renders TimeAllocationChart and QuestionPalette with theme tokens and selection', () => {
    const section: AssessmentSection = {
      id: 'sec-1',
      title: 'MCQ Aptitude',
      type: 'quantitative',
      durationMinutes: 30,
      allowCalculator: true,
      questions: [
        {
          id: 'q1',
          type: 'mcq',
          section: 'quantitative',
          subject: 'quant_arithmetic',
          subtopic: 'Percentages',
          difficulty: 'Easy',
          question: 'Sample Q1',
          marks: 2,
          negativeMarks: 0,
          options: [],
          correctOptionId: 'A',
          explanation: { summary: 'Because A', steps: ['Step 1'] },
        },
        {
          id: 'q2',
          type: 'mcq',
          section: 'quantitative',
          subject: 'quant_arithmetic',
          subtopic: 'Percentages',
          difficulty: 'Easy',
          question: 'Sample Q2',
          marks: 2,
          negativeMarks: 0,
          options: [],
          correctOptionId: 'B',
          explanation: { summary: 'Because B', steps: ['Step 1'] },
        },
      ],
    };
    const onSelectQuestion = vi.fn();

    const { container } = render(
      <>
        <TimeAllocationChart p1Minutes={18} p2Minutes={27} totalDurationMinutes={45} pacingRating="Balanced" />
        <QuestionPalette
          section={section}
          currentQuestionIndex={0}
          onSelectQuestion={onSelectQuestion}
          getQuestionStatus={(id) => (id === 'q1' ? 'marked_for_review' : 'answered')}
        />
      </>
    );

    expect(container.innerHTML).not.toMatch(/indigo-|purple-/);
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(onSelectQuestion).toHaveBeenCalledWith(1);
  });
});
