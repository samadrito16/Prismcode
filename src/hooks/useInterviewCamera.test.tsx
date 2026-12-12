import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useInterviewCamera } from './useInterviewCamera';

function CameraPreview({ onFinish }: { onFinish: (frames?: string[]) => void }) {
  const camera = useInterviewCamera(true);
  return (
    <>
      {camera.enabled && <video aria-label="Preview" ref={camera.previewRef} />}
      <button onClick={() => void camera.start()}>Enable</button>
      <button onClick={camera.stop}>Disable</button>
      <button onClick={() => onFinish(camera.takeForReport())}>Finish</button>
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('requests no camera access until opt-in and discards samples when switched off', async () => {
  const track = Object.assign(new EventTarget(), { readyState: 'live', stop: vi.fn() });
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [track], getVideoTracks: () => [track] }));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D));
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,synthetic');
  const onFinish = vi.fn();
  render(<CameraPreview onFinish={onFinish} />);
  expect(getUserMedia).not.toHaveBeenCalled();

  const enableAndSample = async () => {
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Enable' })); });
    const preview = screen.getByLabelText('Preview');
    Object.defineProperties(preview, {
      videoWidth: { value: 480 },
      videoHeight: { value: 360 },
      readyState: { value: 2 },
    });
    fireEvent.loadedData(preview);
  };
  await enableAndSample();
  expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
  fireEvent.click(screen.getByRole('button', { name: 'Disable' }));
  expect(track.stop).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  expect(onFinish).toHaveBeenLastCalledWith(undefined);

  await enableAndSample();
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  expect(track.stop).toHaveBeenCalledTimes(2);
  expect(onFinish).toHaveBeenLastCalledWith(['synthetic']);
});
