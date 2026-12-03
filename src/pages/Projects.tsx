import { ArrowRight, Clock, FolderGit2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Projects() {
  return (
    <div className="relative min-h-[75vh] w-full max-w-5xl mx-auto px-4 sm:px-6 py-12 flex flex-col justify-center items-center space-y-10 animate-in fade-in duration-300">
      <div className="text-center space-y-4 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <Clock size={13} />
          <span>In development</span>
        </div>

        <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
          Guided Real-World Software Projects
        </h1>

        <p className="text-sm sm:text-base text-slate-600 dark:text-neutral-400 leading-relaxed max-w-xl mx-auto">
          Guided, end-to-end software projects are being prepared. For now, you can practice with the problem library or use the code editor.
        </p>
      </div>

      <div className="glass-dropdown-menu rounded-2xl p-6 sm:p-10 border relative overflow-hidden text-center space-y-6 max-w-xl w-full mx-auto">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 mx-auto">
          <FolderGit2 size={24} />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Projects are not available yet
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">
            This page does not collect contact details. Check back later for project workspaces and guided milestones.
          </p>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-xs">
          <Link
            to="/problems"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-neutral-300 hover:text-cyan-500 transition"
          >
            <span>Explore Practice Problems</span>
            <ArrowRight size={12} />
          </Link>
          <span className="text-slate-300 dark:text-neutral-700">&bull;</span>
          <Link
            to="/editor"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-neutral-300 hover:text-cyan-500 transition"
          >
            <span>Open Code Editor</span>
            <ArrowRight size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}
