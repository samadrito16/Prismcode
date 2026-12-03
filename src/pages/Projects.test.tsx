/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Projects from './Projects';

describe('Projects page', () => {
  it('states that projects are not available and does not collect emails', () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Projects /></MemoryRouter>);

    expect(screen.getByText('In development')).toBeTruthy();
    expect(screen.getByText('Projects are not available yet')).toBeTruthy();
    expect(screen.getByText(/does not collect contact details/i)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText(/on the early access list/i)).toBeNull();
    expect(screen.getByRole('link', { name: /explore practice problems/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /open code editor/i })).toBeTruthy();
  });
});
