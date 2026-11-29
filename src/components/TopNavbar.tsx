import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  Code2,
  Compass,
  Contrast,
  Crown,
  Flame,
  FolderGit2,
  GraduationCap,
  Layers,
  Map,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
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
  const { drawerAvailable, openDrawer } = useAi();
  const { theme, setTheme } = useApp();

  const [openMenu, setOpenMenu] = useState<NavDropdown>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [overviewActive, setOverviewActive] = useState(false);

  const learnRef = useRef<HTMLDivElement>(null);
  const practiceRef = useRef<HTMLDivElement>(null);
  const prepRef = useRef<HTMLDivElement>(null);
  const competeRef = useRef<HTMLDivElement>(null);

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

  // Close dropdowns on route changes, and reset overview active state if leaving dashboard
  useEffect(() => {
    setOpenMenu(null);
    if (location.pathname !== '/dashboard' && location.pathname !== '/') {
      setOverviewActive(false);
    }
  }, [location.pathname]);

  // Handle outside clicks and escape key
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      const refs = [learnRef, practiceRef, prepRef, competeRef];
      const clickedInside = refs.some((ref) => ref.current?.contains(target));
      if (!clickedInside) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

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
        className={`mx-auto flex h-[52px] w-full ${
          isFullWidthNav ? 'max-w-none px-4 sm:px-6 lg:px-8' : 'max-w-[1560px] px-3 sm:px-5 lg:px-7'
        } items-center justify-between`}
      >
        {/* Left Side: Brand & Navigation */}
        <div className="flex items-center gap-2 sm:gap-6">
          {/* Website Name & Logo */}
          <NavLink
            to="/dashboard"
            onClick={() => setOverviewActive(true)}
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90 shrink-0"
            aria-label="PrismCode home"
          >
            <PrismMark size={24} className="shrink-0" />
            <span className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
              PrismCode
            </span>
          </NavLink>

          {/* Desktop Nav Items */}
          <nav
            aria-label="Main Navigation"
            className="hidden md:flex items-center gap-1 text-xs"
          >
            {/* Overview */}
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
                  size={12}
                  className={`transition-transform duration-150 ${learnOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {learnOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-64 rounded-2xl p-1.5 shadow-2xl z-50"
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 dark:text-amber-400 border border-amber-500/20 shadow-xs">
                      <Sparkles size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Pattern Mastery</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Algorithmic mental models</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-500 dark:text-cyan-400 border border-cyan-500/20 shadow-xs">
                      <Map size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Learning Paths</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Step-by-step career tracks</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20 shadow-xs">
                      <Compass size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Code Editor</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Personal coding workspace</div>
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
                  size={12}
                  className={`transition-transform duration-150 ${practiceOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {practiceOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-64 rounded-2xl p-1.5 shadow-2xl z-50"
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20 shadow-xs">
                      <Code2 size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Problems</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">All practice problems</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20 shadow-xs">
                      <Flame size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Daily Challenges</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Daily curated exercises</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-500 dark:text-purple-400 border border-purple-500/20 shadow-xs">
                      <Search size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Debugging Arena</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Patch broken repos &amp; failing tests</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-500 dark:text-sky-400 border border-sky-500/20 shadow-xs">
                      <Layers size={14} />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-xs text-slate-900 dark:text-white">Role Specific</span>
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                          UI·API·SQL
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">GreatFrontEnd practical coding</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-500 dark:text-cyan-400 border border-cyan-500/20 shadow-xs">
                      <FolderGit2 size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-xs text-slate-900 dark:text-white">Projects</span>
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                          Soon
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Guided real-world builds</div>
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
                  size={12}
                  className={`transition-transform duration-150 ${prepOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {prepOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-64 rounded-2xl p-1.5 shadow-2xl z-50"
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20 shadow-xs">
                      <Timer size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Mock Interview</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Timed proctored coding rounds</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-500/10 text-orange-500 dark:text-orange-400 border border-orange-500/20 shadow-xs">
                      <GraduationCap size={14} />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-xs text-slate-900 dark:text-white">Placement Mocks</span>
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30">
                          TCS·Infy
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Company OAs &amp; Aptitude</div>
                    </div>
                  </NavLink>
                </div>
              )}
            </div>

            {/* Year Planner */}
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
                  size={12}
                  className={`transition-transform duration-150 ${competeOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {competeOpen && (
                <div
                  className="glass-dropdown-menu absolute left-0 top-full mt-2 w-60 rounded-2xl p-1.5 shadow-2xl z-50"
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 dark:text-amber-400 border border-amber-500/20 shadow-xs">
                      <Trophy size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Contests</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Weekly proctored campus rounds</div>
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
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20 shadow-xs">
                      <Crown size={14} />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Leaderboard</div>
                      <div className="text-[10px] text-slate-700 dark:text-neutral-400">Global coder rankings &amp; streaks</div>
                    </div>
                  </NavLink>
                </div>
              )}
            </div>

            {/* Admin (Only if Admin Role) */}
            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `top-nav-box ${isActive ? 'top-nav-box-active' : ''} text-amber-600 dark:text-amber-400/80`
                }
              >
                <ShieldCheck size={13} className="text-amber-500 dark:text-amber-400" />
                <span>Admin</span>
              </NavLink>
            )}
          </nav>
        </div>

        {/* Right Side: Search, Theme, Settings & Accounts */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {drawerAvailable && <button type="button" className="top-nav-icon-btn"
            aria-label="Ask PrismCode AI" aria-haspopup="dialog" title="Ask PrismCode AI (Ctrl/Cmd+Shift+A)"
            onClick={() => openDrawer()}><Sparkles size={15} /></button>}
          {/* Quick Search */}
          <button
            type="button"
            onClick={openCommandPalette}
            className="top-nav-icon-btn hidden sm:inline-flex"
            aria-label="Search problems and commands (Ctrl+K)"
            title="Search (Ctrl+K)"
          >
            <Search size={14} />
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="top-nav-icon-btn"
            aria-label="Toggle theme mode"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <Contrast size={14} />
          </button>

          {/* Settings Button */}
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `top-nav-icon-btn ${isActive ? 'top-nav-box-active' : ''}`
            }
            aria-label="Settings"
            title="Settings"
          >
            <Settings size={14} />
          </NavLink>

          {/* Account Pill Menu (when logged in) or Sign In button (when guest) */}
          {user ? (
            <AccountMenu variant="topbar" />
          ) : (
            <NavLink
              to="/login"
              state={{ backgroundLocation: location }}
              className="btn-primary h-7 px-3 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-xs"
            >
              <span>Sign in</span>
            </NavLink>
          )}

          {/* Mobile Menu Hamburger */}
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="top-nav-icon-btn md:hidden"
            aria-label="Open mobile navigation menu"
          >
            <Menu size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
