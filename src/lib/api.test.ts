import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, setApiAuthTokenGetter } from './api';

describe('apiFetch multipart requests', () => {
  afterEach(() => {
    setApiAuthTokenGetter(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lets the browser set the multipart boundary for FormData', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const body = new FormData();
    body.append('resume', new Blob(['resume text']), 'resume.txt');

    await apiFetch('/ai/interview/resume', { method: 'POST', body, silent: true });

    const options = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(options.headers).has('Content-Type')).toBe(false);
  });

  it('continues to mark JSON request bodies as application/json', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await apiFetch('/ai/live/session', { method: 'POST', body: JSON.stringify({ voice: 'Aoede' }), silent: true });

    const options = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(options.headers).get('Content-Type')).toBe('application/json');
  });
});
