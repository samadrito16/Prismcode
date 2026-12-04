import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LiveCoachVoicePicker } from './LiveCoachVoicePicker';

const { getVoices, setVoice } = vi.hoisted(() => ({ getVoices: vi.fn(), setVoice: vi.fn() }));
vi.mock('../../context/AppContext', () => ({
  useApp: () => ({ liveCoachVoice: 'Aoede', setLiveCoachVoice: setVoice }),
}));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'learner' } }) }));
vi.mock('../../services/aiService', () => ({ getLiveCoachVoices: getVoices }));

afterEach(cleanup);

it('reveals and loads the searchable voice catalog only after opening the dropdown', async () => {
  getVoices.mockResolvedValue({
    defaultVoice: 'Aoede', selectedVoice: null, hasNextPage: false,
    voices: [{ id: 'Megh', name: 'Megh', language: 'bn-BD' }],
  });
  render(<LiveCoachVoicePicker />);
  const dropdown = screen.getByText('Aoede').closest('summary')!;
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(getVoices).not.toHaveBeenCalled();

  fireEvent.click(dropdown);
  const option = await screen.findByRole('button', { name: /Megh/ });
  expect(getVoices).toHaveBeenCalledWith('', 1, 'Aoede', expect.any(AbortSignal));
  expect(screen.getByRole('searchbox')).toBeTruthy();
  fireEvent.click(option);
  expect(setVoice).toHaveBeenCalledWith('Megh');

  fireEvent.click(dropdown);
  await waitFor(() => expect(screen.queryByRole('searchbox')).toBeNull());
});
