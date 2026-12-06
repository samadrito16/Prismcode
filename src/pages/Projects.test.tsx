import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Projects from './Projects';

it('lists all four guided projects with workspace links', () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Projects /></MemoryRouter>);
  const links = screen.getAllByRole('link', { name: /open /i });
  expect(links).toHaveLength(4);
  expect(links[0].getAttribute('href')).toBe('/projects/mini-redis-lite');
  expect(screen.getAllByText(/3 milestones/)).toHaveLength(4);
});
