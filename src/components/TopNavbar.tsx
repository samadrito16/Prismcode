import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  Code2,
  Compass,
  Crown,
  Flame,
  FolderGit2,
  GraduationCap,
  Layers,
  Map,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Terminal,
  Timer,
  Trophy,
} from 'lucide-react';
import { useUi } from '../context/UiContext';
import { useAuth } from '../context/AuthContext';
import { useAi } from '../context/AiContext';
import { useApp } from '../context/AppContext';
import { getLenis } from '../lib/smoothScroll';
import AccountMenu from './AccountMenu';
import { PrismMark } from './PrismLogo';

type NavDropdown = 'learn' | 'practice' | 'prep' | 'compete' | null;

interface TopNavbarProps {
  onOpenMobileMenu?: () => void;
}

export default function TopNavbar({ onOpenMobileMenu }: TopNavbarProps) {
  const location = useLocation();
  const { openCommandPalette } = useUi();
  const { user } = useAuth();
  const { drawerAvailable, openDrawer, liveCoach } = useAi();
  const { theme, setTheme } = useApp();

  const [openMenu, setOpenMenu] = useState<NavDropdown>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [overviewActive, setOverviewActive] = useState(false);

  const learnRef = useRef<HTMLDivElement>(null);
  const practiceRef = useRef<HTMLDivElement>(null);
  const prepRef = useRef<HTMLDivElement>(null);
  const competeRef = useRef<HTMLDivElement>(null);
  const aiMenuRef = useRef<HTMLDetailsElement>(null);

  const learnOpen = openMenu === 'learn';
  const practiceOpen = openMenu === 'practice';
  const prepOpen = openMenu === 'prep';
  const competeOpen = openMenu === 'compete';

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      setIsScrolled(scrollY > 2);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });

    const lenis = getLenis();
    if (lenis) {
      lenis.on('scroll', handleScroll);
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (lenis) {
        lenis.off('scroll', handleScroll);
      }
    };
  }, [location.pathname]);

  useEffect(() => {
    setOpenMenu(null);
    if (location.pathname !== '/dashboard' && location.pathname !== '/') {
      setOverviewActive(false);
    }
  }, [location.pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (aiMenuRef.current && !aiMenuRef.current.contains(target)) {
        aiMenuRef.current.open = false;
      }
      const refs = [learnRef, practiceRef, prepRef, competeRef];
      const clickedInside = refs.some((ref) => ref.current?.contains(target));
      if (!clickedInside) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        if (aiMenuRef.current?.open) {
          aiMenuRef.current.open = false;
          aiMenuRef.current.querySelector('summary')?.focus();
        }
      }
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (drawerAvailable && !event.repeat && event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyL') {
        event.preventDefault();
        liveCoach.show();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [drawerAvailable, liveCoach]);

  const isLearnActive =
    location.pathname.startsWith('/mastery') ||
    location.pathname.startsWith('/learning-paths') ||
    location.pathname.startsWith('/editor');

  const isPracticeActive =
    location.pathname.startsWith('/problems') ||
    location.pathname.startsWith('/daily-challenges') ||
    location.pathname.startsWith('/review') ||
    location.pathname.startsWith('/role-specific') ||
    location.pathname.startsWith('/workspace') ||
    location.pathname.startsWith('/projects');

  const isPrepActive =
    location.pathname.startsWith('/interview') ||
    location.pathname.startsWith('/placement');

  const isCompeteActive =
    location.pathname.startsWith('/contests') ||
    location.pathname.startsWith('/leaderboard');

  const isYearPlanner = location.pathname.startsWith('/year');
  const isFullWidthNav =
    isYearPlanner ||
    location.pathname.startsWith('/interview') ||
    location.pathname.startsWith('/placement');

  return (
    <header className={`top-navbar-root ${isScrolled ? 'is-scrolled' : ''}`}>
      <div
        className={`mx-auto flex h-14 w-full ${
          isFullWidthNav ? 'max-w-none px-4 sm:px-6 lg:px-8' : 'max-w-[1440px] px-4 sm:px-6 lg:px-8'
        } items-center justify-between`}
      >
        {/* Left Side: Brand & Navigation */}
        <div className="flex items-center gap-4 sm:gap-6">
          <NavLink
            to="/dashboard"
            onClick={() => setOverviewActive(true)}
            className="flex items-center gap-2.5 transition-opacity hover:opacity-85 shrink-0"
            aria-label="PrismCode home"
          >
            <PrismMark size={24} className="shrink-0" />
            <span className="font-display text-base font-medium tracking-tight text-primary">
              PrismCode
            </span>
          </NavLink>

          {/* Desktop Nav Items */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
            <NavLink
              to="/dashboard"
              onClick={() => setOverviewActive(true)}
              className={() =>
                `top-nav-box ${
                  overviewActive && (location.pathname === '/dashboard' || location.pathname === '/')
                    ? 'top-nav-box-active'
                    : ''
                }`
              }
            >
              Overview
            </NavLink>

            {/* Learn Dropdown */}
            <div className="relative" ref={learnRef}>
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'learn' ? null : 'learn'))}
                aria-expanded={learnOpen}
                aria-haspopup="menu"
                className={`top-nav-box ${isLearnActive || learnOpen ? 'top-nav-box-active' : ''}`}
              >
                <span>Learn</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.5}
                  className={`transition-transform duration-150 ${learnOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {learnOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-64 rounded-xl p-1.5 z-50"
                  role="menu"
                >
                  <NavLink
                    to="/mastery"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Layers size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Pattern Mastery</div>
                      <div className="text-xs text-muted">Algorithmic mental models</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/learning-paths"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Map size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Learning Paths</div>
                      <div className="text-xs text-muted">Step-by-step DSA tracks</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/editor"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Terminal size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Code Editor</div>
                      <div className="text-xs text-muted">Multi-language scratchpad</div>
                    </div>
                  </NavLink>
                </div>
              )}
            </div>

            {/* Practice Dropdown */}
            <div className="relative" ref={practiceRef}>
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'practice' ? null : 'practice'))}
                aria-expanded={practiceOpen}
                aria-haspopup="menu"
                className={`top-nav-box ${isPracticeActive || practiceOpen ? 'top-nav-box-active' : ''}`}
              >
                <span>Practice</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.5}
                  className={`transition-transform duration-150 ${practiceOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {practiceOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-64 rounded-xl p-1.5 z-50"
                  role="menu"
                >
                  <NavLink
                    to="/problems"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Code2 size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Problems</div>
                      <div className="text-xs text-muted">All practice problems</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/daily-challenges"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Flame size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Daily Challenges</div>
                      <div className="text-xs text-muted">Daily curated exercises</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/review"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Search size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Debugging Arena</div>
                      <div className="text-xs text-muted">Patch broken repos and tests</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/role-specific"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Compass size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Role Specific</div>
                      <div className="text-xs text-muted">UI, API, and SQL tracks</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/projects"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <FolderGit2 size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm text-primary">Projects</span>
                        <span className="font-mono text-xs text-muted">Preview</span>
                      </div>
                      <div className="text-xs text-muted">Guided multi-file builds</div>
                    </div>
                  </NavLink>
                </div>
              )}
            </div>

            {/* Prep Dropdown */}
            <div className="relative" ref={prepRef}>
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'prep' ? null : 'prep'))}
                aria-expanded={prepOpen}
                aria-haspopup="menu"
                className={`top-nav-box ${isPrepActive || prepOpen ? 'top-nav-box-active' : ''}`}
              >
                <span>Prep</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.5}
                  className={`transition-transform duration-150 ${prepOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {prepOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-64 rounded-xl p-1.5 z-50"
                  role="menu"
                >
                  <NavLink
                    to="/interview"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Timer size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Mock Interview</div>
                      <div className="text-xs text-muted">Timed proctored coding rounds</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/placement"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <GraduationCap size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Placement Mocks</div>
                      <div className="text-xs text-muted">Company OAs and aptitude</div>
                    </div>
                  </NavLink>
                </div>
              )}
            </div>

            <NavLink
              to="/year"
              className={({ isActive }) =>
                `top-nav-box ${isActive ? 'top-nav-box-active' : ''}`
              }
            >
              Year
            </NavLink>

            {/* Compete Dropdown */}
            <div className="relative" ref={competeRef}>
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'compete' ? null : 'compete'))}
                aria-expanded={competeOpen}
                aria-haspopup="menu"
                className={`top-nav-box ${isCompeteActive || competeOpen ? 'top-nav-box-active' : ''}`}
              >
                <span>Compete</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.5}
                  className={`transition-transform duration-150 ${competeOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {competeOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-60 rounded-xl p-1.5 z-50"
                  role="menu"
                >
                  <NavLink
                    to="/contests"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Trophy size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Contests</div>
                      <div className="text-xs text-muted">Weekly proctored rounds</div>
                    </div>
                  </NavLink>

                  <NavLink
                    to="/leaderboard"
                    onClick={() => setOpenMenu(null)}
                    className={({ isActive }) =>
                      `top-dropdown-item ${isActive ? 'top-dropdown-item-active' : ''}`
                    }
                    role="menuitem"
                  >
                    <Crown size={16} strokeWidth={1.5} className="shrink-0 text-muted" />
                    <div>
                      <div className="font-medium text-sm text-primary">Leaderboard</div>
                      <div className="text-xs text-muted">Global coder standings</div>
                    </div>
                  </NavLink>
                </div>
              )}
            </div>

            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `top-nav-box ${isActive ? 'top-nav-box-active' : ''}`
                }
              >
                <ShieldCheck size={16} strokeWidth={1.5} className="text-muted" />
                <span>Admin</span>
              </NavLink>
            )}
          </nav>
        </div>

        {/* Right Side: AI Drawer, Search, Theme, Settings & Account */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {drawerAvailable && (
            <details className="relative" ref={aiMenuRef}>
              <summary
                className="apple-press inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-primary transition-colors hover:bg-[var(--ca-surface-muted)]"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
                aria-label="AI tools"
              >
                <MessageSquare size={15} strokeWidth={1.5} className="text-muted" />
                <span>AI</span>
                <ChevronDown size={13} strokeWidth={1.5} className="text-muted" />
              </summary>
              <div
                className="apple-glass-popover absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl p-1.5"
                style={{ transformOrigin: 'top right' }}
              >
                <button
                  type="button"
                  className="apple-press flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--ca-surface-muted)]"
                  onClick={() => {
                    if (aiMenuRef.current) aiMenuRef.current.open = false;
                    openDrawer();
                  }}
                >
                  <span
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-primary"
                    style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
                  >
                    <MessageSquare size={15} strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-primary">PrismCode AI</span>
                      <span className="ca-kbd text-xs">⇧⌘A</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">Concepts &amp; site help</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="apple-press flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--ca-surface-muted)]"
                  onClick={() => {
                    if (aiMenuRef.current) aiMenuRef.current.open = false;
                    liveCoach.show();
                  }}
                >
                  <span
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-primary"
                    style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
                  >
                    <Mic size={15} strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-primary">Live Coach</span>
                      <span className="ca-kbd text-xs">⌥⇧L</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">Voice &amp; screen assistance</span>
                  </span>
                </button>
              </div>
            </details>
          )}

          <button
            type="button"
            onClick={openCommandPalette}
            className="top-nav-icon-btn apple-press hidden sm:inline-flex"
            aria-label="Search problems and commands (Ctrl+K)"
            title="Search (Ctrl+K)"
          >
            <Search size={16} strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="top-nav-icon-btn apple-press inline-flex"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? (
              <Sun size={16} strokeWidth={1.6} className="transition-transform duration-200" />
            ) : (
              <Moon size={16} strokeWidth={1.6} className="transition-transform duration-200" />
            )}
          </button>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `top-nav-icon-btn apple-press inline-flex ${isActive ? 'bg-[var(--ca-surface-muted)] text-primary' : ''}`
            }
            aria-label="Open settings"
            title="Settings"
          >
            <Settings size={16} strokeWidth={1.5} />
          </NavLink>

          {user ? (
            <AccountMenu variant="topbar" />
          ) : (
            <NavLink
              to="/login"
              state={{ backgroundLocation: location }}
              className="btn-primary h-8 px-3 text-xs font-medium rounded-lg flex items-center gap-1.5"
            >
              <span>Sign in</span>
            </NavLink>
          )}

          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="top-nav-icon-btn md:hidden"
            aria-label="Open mobile navigation menu"
          >
            <Menu size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </header>
  );
}
