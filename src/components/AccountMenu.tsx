import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronsUpDown, LoaderCircle, LogOut, Settings, ShieldCheck, TrendingUp, UserRound } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { getProfileInitials } from '../lib/profileStorage';
import ProfileAvatar from './ProfileAvatar';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export default function AccountMenu({
  onAction,
  variant = 'topbar',
  collapsed = false,
}: {
  onAction?: () => void;
  variant?: 'topbar' | 'mobile' | 'sidebar';
  collapsed?: boolean;
}) {
  const { profile } = useApp();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const displayName = profile.updatedAt ? profile.displayName : (user?.name ?? profile.displayName);
  const initials = getProfileInitials(displayName).slice(0, 1) || 'U';

  async function handleSignOut() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError(null);

    try {
      await signOut();
      setOpen(false);
      onAction?.();
      navigate('/login');
    } catch (err: unknown) {
      setLogoutError(err instanceof Error ? err.message : 'Sign out failed');
    } finally {
      setIsLoggingOut(false);
    }
  }

  if (variant === 'topbar') {
    return (
      <MotionConfig reducedMotion="user">
        <div className="relative" ref={ref}>
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label={`Account menu for ${displayName}`}
            className="apple-press group flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs text-primary transition-colors select-none"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
          >
            <div
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs font-medium text-primary"
              style={{ background: 'var(--ca-surface)', border: '1px solid var(--ca-border)' }}
            >
              {initials}
            </div>
            <span className="hidden sm:inline font-medium text-xs text-primary max-w-32 sm:max-w-40 truncate">
              {displayName}
            </span>
            <ChevronDown
              size={14}
              strokeWidth={1.5}
              className={`text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            />
          </button>

          <AnimatePresence>
            {open && (
              <motion.div
                key="account-topbar-menu"
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.16, ease: EASE_OUT } }}
                exit={{ opacity: 0, y: -3, scale: 0.97, transition: { duration: 0.11, ease: EASE_OUT } }}
                style={{ transformOrigin: 'top right' }}
                className="ca-glass-menu absolute right-0 top-full mt-2 w-56 rounded-xl p-1.5 z-50 text-left"
                role="menu"
              >
                <div className="mb-1 border-b px-2.5 py-2" style={{ borderColor: 'var(--ca-border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-medium text-primary">{displayName}</p>
                    {user?.role === 'admin' && (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-secondary border" style={{ borderColor: 'var(--ca-border)' }}>
                        <ShieldCheck size={12} strokeWidth={1.5} /> Admin
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted">{user?.email ?? 'Guest user'}</p>
                </div>

                {logoutError && (
                  <p className="px-2.5 py-1 text-xs text-rose-500 font-medium">{logoutError}</p>
                )}

                <Link
                  to="/profile"
                  onClick={() => {
                    setOpen(false);
                    onAction?.();
                  }}
                  className="dropdown-item text-xs"
                  role="menuitem"
                >
                  <UserRound size={16} strokeWidth={1.5} className="text-muted" />
                  <span>Profile</span>
                </Link>

                <Link
                  to="/progress"
                  onClick={() => {
                    setOpen(false);
                    onAction?.();
                  }}
                  className="dropdown-item text-xs"
                  role="menuitem"
                >
                  <TrendingUp size={16} strokeWidth={1.5} className="text-muted" />
                  <span>Progress</span>
                </Link>

                <Link
                  to="/settings"
                  onClick={() => {
                    setOpen(false);
                    onAction?.();
                  }}
                  className="dropdown-item text-xs"
                  role="menuitem"
                >
                  <Settings size={16} strokeWidth={1.5} className="text-muted" />
                  <span>Settings</span>
                </Link>

                {user?.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={() => {
                      setOpen(false);
                      onAction?.();
                    }}
                    className="dropdown-item text-xs"
                    role="menuitem"
                  >
                    <ShieldCheck size={16} strokeWidth={1.5} className="text-muted" />
                    <span>Admin dashboard</span>
                  </Link>
                )}

                <div className="my-1 border-t" style={{ borderColor: 'var(--ca-border)' }} />

                {user ? (
                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={handleSignOut}
                    className="dropdown-item text-xs text-rose-600 dark:text-rose-400 disabled:opacity-60"
                    role="menuitem"
                  >
                    {isLoggingOut ? (
                      <>
                        <LoaderCircle size={16} strokeWidth={1.5} className="animate-spin" /> Signing out…
                      </>
                    ) : (
                      <>
                        <LogOut size={16} strokeWidth={1.5} /> Sign out
                      </>
                    )}
                  </button>
                ) : (
                  <Link
                    to="/login"
                    state={{ backgroundLocation: location }}
                    onClick={() => {
                      setOpen(false);
                      onAction?.();
                    }}
                    className="dropdown-item text-xs themed-link"
                    role="menuitem"
                  >
                    <UserRound size={16} strokeWidth={1.5} /> Sign in / register
                  </Link>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </MotionConfig>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <div
        className={`glass-dropdown-menu account-popover absolute bottom-full left-0 z-50 mb-2 rounded-xl p-1.5 ${
          collapsed ? 'w-56' : 'right-0'
        } ${open ? 'account-popover-open' : ''}`}
        aria-hidden={!open}
      >
        <div className="mb-1.5 border-b px-2.5 py-2" style={{ borderColor: 'var(--ca-border)' }}>
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-medium text-primary">{displayName}</p>
            {user?.role === 'admin' && (
              <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-secondary border" style={{ borderColor: 'var(--ca-border)' }}>
                <ShieldCheck size={12} strokeWidth={1.5} /> Admin
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted">{user?.email ?? 'Not signed in'}</p>
        </div>

        {logoutError && (
          <p className="px-2 py-1 text-xs text-rose-500 font-medium">
            {logoutError}
          </p>
        )}

        <Link
          to="/profile"
          onClick={() => { setOpen(false); onAction?.(); }}
          className="dropdown-item text-xs"
        >
          <UserRound size={16} strokeWidth={1.5} className="text-muted" /> Profile
        </Link>

        <Link
          to="/progress"
          onClick={() => { setOpen(false); onAction?.(); }}
          className="dropdown-item text-xs"
        >
          <TrendingUp size={16} strokeWidth={1.5} className="text-muted" /> Progress
        </Link>

        <Link
          to="/settings"
          onClick={() => { setOpen(false); onAction?.(); }}
          className="dropdown-item text-xs"
        >
          <Settings size={16} strokeWidth={1.5} className="text-muted" /> Settings
        </Link>

        {user ? (
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={handleSignOut}
            className="dropdown-item w-full text-left text-xs text-rose-600 dark:text-rose-400 disabled:opacity-60"
          >
            {isLoggingOut ? (
              <>
                <LoaderCircle size={16} strokeWidth={1.5} className="animate-spin" /> Signing out…
              </>
            ) : (
              <>
                <LogOut size={16} strokeWidth={1.5} /> Sign out
              </>
            )}
          </button>
        ) : (
          <Link
            to="/login"
            state={{ backgroundLocation: location }}
            onClick={() => { setOpen(false); onAction?.(); }}
            className="dropdown-item text-xs themed-link"
          >
            <UserRound size={16} strokeWidth={1.5} /> Sign in / register
          </Link>
        )}
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`account-trigger flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
          open ? 'account-trigger-active' : ''
        }`}
      >
        <ProfileAvatar
          displayName={displayName}
          avatarMode={profile.avatarMode}
          avatarColor={profile.avatarColor}
          avatarImage={profile.avatarImage}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-primary">{displayName}</p>
          <p className="truncate text-xs text-muted">
            {user ? (user.role === 'admin' ? 'Administrator' : 'Member') : 'Guest'}
          </p>
        </div>
        <ChevronsUpDown size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
      </button>
    </div>
  );
}
