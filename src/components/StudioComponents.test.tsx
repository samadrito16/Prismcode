/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EditorSettingsPopover from './EditorSettingsPopover';
import TimeAllocationChart from './interview/TimeAllocationChart';
import type { EditorPreferences } from '../hooks/useEditorPreferences';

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

  it('renders TimeAllocationChart with theme tokens', () => {
    const { container } = render(
      <TimeAllocationChart p1Minutes={18} p2Minutes={27} totalDurationMinutes={45} pacingRating="Balanced" />
    );

    expect(container.innerHTML).not.toMatch(/indigo-|purple-/);
    expect(screen.getByText('Balanced')).toBeTruthy();
  });
});
