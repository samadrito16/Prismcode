import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LanguageSelect } from './LanguageSelect';

afterEach(cleanup);

const OPTIONS = [
  { id: 'python', label: 'Python 3', dotClass: 'bg-sky-400', hint: '.py' },
  { id: 'java', label: 'Java', dotClass: 'bg-orange-400', hint: '.java' },
  { id: 'rust', label: 'Rust', dotClass: 'bg-orange-500', hint: '.rs' },
] as const;

describe('LanguageSelect', () => {
  it('opens a custom listbox and selects a language on click', () => {
    const onChange = vi.fn();
    render(<LanguageSelect value="python" options={OPTIONS} onChange={onChange} />);

    const trigger = screen.getByRole('button', { name: 'Choose programming language' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.querySelector('[data-lang-logo="python"]')).toBeTruthy();

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeTruthy();
    expect(listbox.querySelector('[data-lang-logo="java"]')).toBeTruthy();
    expect(listbox.querySelector('[data-lang-logo="rust"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('option', { name: /Java/i }));
    expect(onChange).toHaveBeenCalledWith('java');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('supports keyboard navigation and Escape dismissal', () => {
    const onChange = vi.fn();
    render(<LanguageSelect value="python" options={OPTIONS} onChange={onChange} />);

    const trigger = screen.getByRole('button', { name: 'Choose programming language' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    const listbox = screen.getByRole('listbox');
    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    fireEvent.keyDown(listbox, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('java');

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
