import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { getCoachStatus, type AiMode, type CoachStatus } from '../services/aiService';

interface AiContextValue {
  status?: CoachStatus;
  statusError: string;
  refreshStatus: () => Promise<void>;
  canUseMode: (mode: AiMode) => boolean;
  isProctoredRoute: boolean;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
}

const AiContext = createContext<AiContextValue | undefined>(undefined);
const PROCTORED_PATHS = ['/contests/:contestId', '/interview/:roundId', '/placement/:assessmentId'];

export function isAiProctoredRoute(pathname: string, search: string): boolean {
  const query = new URLSearchParams(search);
  return PROCTORED_PATHS.some(path => matchPath({ path, end: false }, pathname) !== null)
    || (['contestId', 'contest', 'roundId', 'assessmentId'].some(key => query.has(key))
      && matchPath('/workspace/:problemId', pathname) !== null);
}

export function AiProvider({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const { user, status: authStatus } = useAuth();
  const isProctoredRoute = isAiProctoredRoute(pathname, search);
  const account = authStatus === 'authenticated' && user ? 'user:' + user.id
    : authStatus === 'unauthenticated' ? 'guest' : undefined;
  const [snapshot, setSnapshot] = useState<{ account: string; status?: CoachStatus; error: string }>();
  const [drawerRequested, setDrawerRequested] = useState(false);
  const pending = useRef<{ controller: AbortController; promise: Promise<void> }>();

  const refreshStatus = useCallback(async () => {
    if (!account || isProctoredRoute) return;
    if (pending.current) return pending.current.promise;
    const controller = new AbortController();
    const promise = getCoachStatus(controller.signal).then(status => {
      if (!controller.signal.aborted) setSnapshot({ account, status, error: '' });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setSnapshot(previous => ({
          account,
          status: previous?.account === account ? previous.status : undefined,
          error: 'The credit balance could not be loaded.',
        }));
      }
    }).finally(() => {
      if (pending.current?.controller === controller) pending.current = undefined;
    });
    pending.current = { controller, promise };
    return promise;
  }, [account, isProctoredRoute]);

  useEffect(() => {
    void refreshStatus();
    if (!account || isProctoredRoute) return;
    const timer = window.setInterval(() => void refreshStatus(), 30_000);
    return () => {
      window.clearInterval(timer);
      pending.current?.controller.abort();
      pending.current = undefined;
    };
  }, [account, isProctoredRoute, refreshStatus]);

  useEffect(() => {
    setDrawerRequested(false);
  }, [account, isProctoredRoute]);

  const current = account && snapshot?.account === account ? snapshot : undefined;
  const status = current?.status;
  const canUseMode = useCallback((mode: AiMode) => Boolean(!isProctoredRoute && status?.globalEnabled && status.liveAvailable
    && !status.disabledModes[mode] && status.credits.remaining >= (status.creditCosts[mode] ?? Infinity)), [isProctoredRoute, status]);

  return <AiContext.Provider value={{
    status, statusError: current?.error ?? '', refreshStatus, canUseMode, isProctoredRoute,
    drawerOpen: !isProctoredRoute && drawerRequested,
    openDrawer: () => { if (!isProctoredRoute) setDrawerRequested(true); },
    closeDrawer: () => setDrawerRequested(false),
    toggleDrawer: () => { if (!isProctoredRoute) setDrawerRequested(open => !open); },
  }}>{children}</AiContext.Provider>;
}

export function useAi() {
  const context = useContext(AiContext);
  if (!context) throw new Error('useAi must be used within AiProvider');
  return context;
}
