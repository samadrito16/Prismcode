import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';

vi.mock('../context/AiContext', () => ({
  useAi: () => ({
    status: { globalEnabled: true, disabledModes: {}, isProctoredSession: false },
    isProctoredRoute: true,
  }),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'test-user' }, status: 'ready' }),
}));

import { useAiInlineAutocomplete } from './useAiInlineAutocomplete';

afterEach(cleanup);

describe('useAiInlineAutocomplete', () => {
  it('keeps AI suggestions disabled on proctored routes', () => {
    const { result } = renderHook(() => useAiInlineAutocomplete(['javascript'], {
      enabled: true,
      completionStyle: 'single_line',
    }));

    expect(result.current.enabled).toBe(false);
    expect(result.current.inlineSuggest.enabled).toBe(false);
  });
});
