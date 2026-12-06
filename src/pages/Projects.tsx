import { ArrowRight, FolderGit2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { projectsCatalog } from '../data/projects/projectsCatalog';

export default function Projects() {
  return <main className="mx-auto max-w-6xl space-y-7 px-4 py-10 sm:px-8">
    <header className="space-y-2 border-b border-[var(--ca-border)] pb-6">
      <h1 className="text-3xl font-medium text-primary">Guided engineering projects</h1>
      <p className="max-w-xl text-sm text-muted">Build a service one milestone at a time. Run integration tests, review your changes, and submit your work for AI review.</p>
    </header>
    <div className="grid gap-4 md:grid-cols-2">
      {projectsCatalog.map(project => <article key={project.id} className="space-y-4 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5">
        <div className="flex items-center gap-2 text-xs text-muted"><FolderGit2 size={16} />{project.stack} · {project.milestones.length} milestones</div>
        <h2 className="text-lg font-medium text-primary">{project.title}</h2>
        <p className="text-sm text-muted">{project.description}</p>
        <Link to={'/projects/' + project.id} className="btn-secondary inline-flex gap-2 text-xs">Open {project.title}<ArrowRight size={14} /></Link>
      </article>)}
    </div>
  </main>;
}
