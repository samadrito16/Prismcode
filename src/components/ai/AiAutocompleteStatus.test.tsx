import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import AiAutocompleteStatus from './AiAutocompleteStatus';

afterEach(cleanup);

describe('AI autocomplete status', () => {
  it('makes an empty result visible', () => {
    render(<AiAutocompleteStatus status="no_suggestion" configured enabled />);
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('No suggestion');
  });

  it('shows when AI suggestions are off or unavailable', () => {
    const { rerender } = render(<AiAutocompleteStatus status="idle" configured={false} enabled={false} />);
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Off');
    rerender(<AiAutocompleteStatus status="unavailable" configured enabled={false} />);
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Unavailable');
  });
});
