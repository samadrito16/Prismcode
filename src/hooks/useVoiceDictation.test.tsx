import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useVoiceDictation } from './useVoiceDictation';

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  dispose: vi.fn(),
  startMic: vi.fn(async (receive: (frame: string) => void) => receive(btoa('\x00'.repeat(128)))),
}));

vi.mock('../lib/api', () => ({ apiRequest: mocks.request }));
vi.mock('../lib/ai/liveMediaClient', () => ({
  LiveMediaClient: class {
    startMic = mocks.startMic;
    dispose = mocks.dispose;
  },
}));

afterEach(() => vi.clearAllMocks());

it('puts the original-language transcript into the draft after stopping the microphone', async () => {
  const onTranscript = vi.fn();
  mocks.request.mockResolvedValueOnce({ transcript: 'বাইনারি সার্চ কীভাবে কাজ করে?' });
  const { result } = renderHook(() => useVoiceDictation({ onTranscript }));
  await act(() => result.current.toggle('Draft'));
  expect(onTranscript).not.toHaveBeenCalled();
  await act(() => result.current.toggle());
  expect(mocks.request).toHaveBeenCalledWith('/ai/dictation', expect.objectContaining({ method: 'POST' }));
  expect(onTranscript).toHaveBeenCalledWith('Draft বাইনারি সার্চ কীভাবে কাজ করে?');
  expect(result.current.listening).toBe(false);
  expect(result.current.processing).toBe(false);
});

it('discards a late result after the composer cancels dictation', async () => {
  const onTranscript = vi.fn();
  let resolve!: (response: { transcript: string }) => void;
  mocks.request.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const { result } = renderHook(() => useVoiceDictation({ onTranscript }));
  await act(() => result.current.toggle());
  let finish!: Promise<void>;
  act(() => { finish = result.current.toggle(); });
  act(() => result.current.stop());
  await act(async () => {
    resolve({ transcript: 'यह देर से आया।' });
    await finish;
  });
  expect(onTranscript).not.toHaveBeenCalled();
  expect(mocks.request.mock.calls[0][1].signal.aborted).toBe(true);
});
