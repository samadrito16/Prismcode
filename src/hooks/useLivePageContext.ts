import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAi } from '../context/AiContext';
import type { LivePageContext } from './useLiveCoach';

export function useLivePageContext({ problemId, title, language, code, result, pendingInputPrompt, editorRevision }: LivePageContext) {
  const { pathname, search } = useLocation();
  const { liveCoach: { setPage, phase, open }, isProctoredRoute, setWorkspaceContext } = useAi();
  useEffect(() => {
    if (isProctoredRoute) {
      setWorkspaceContext?.(undefined);
      return;
    }
    setWorkspaceContext?.({
      route: pathname + search,
      problemId,
      title: title?.slice(0, 180),
      language: language?.slice(0, 40),
      result: result?.slice(0, 320),
    });
    return () => setWorkspaceContext?.(undefined);
  }, [isProctoredRoute, language, pathname, problemId, result, search, setWorkspaceContext, title]);

  useEffect(() => {
    if (isProctoredRoute || (!open && phase === 'idle')) return;
    setPage(pathname + search, {
      problemId, title: title?.slice(0, 180), language: language?.slice(0, 40),
      code: phase === 'idle' ? undefined : code?.slice(0, 16_000),
      result: phase === 'idle' ? undefined : result?.slice(0, 4096),
      pendingInputPrompt: phase === 'idle' ? undefined : pendingInputPrompt?.slice(0, 1024),
      editorRevision: phase !== 'idle' && code !== undefined && code.length <= 16_000 ? editorRevision : undefined,
    });
  }, [setPage, pathname, search, isProctoredRoute, open, phase, problemId, title, language, code, result, pendingInputPrompt, editorRevision]);
}
