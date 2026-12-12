import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Code2,
  FileText,
  FolderGit2,
  Gauge,
  Loader2,
  Trash2,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { mockInterviewApi, type ParsedResume, type ResumeAnalysis, type StoredResumeRecord, type TailoredResume } from '../lib/mockInterviewApi';

type ParsedSectionKey = 'experience' | 'skills' | 'projects' | 'education' | 'certifications';
const EXCLUDED_MISSING_SECTION_RE = /\b(certifications?|certificates?|certs?|education|educational)\b/i;

function formatTailoredResume(source: StoredResumeRecord, tailored: TailoredResume): string {
  const sections = [source.parsed.name, source.contactDetails?.trim()].filter(Boolean);
  const education = tailored.education ?? source.parsed.education ?? [];
  const certifications = tailored.certifications ?? source.parsed.certifications ?? [];

  if (tailored.summary?.trim()) sections.push(`SUMMARY\n${tailored.summary.trim()}`);
  if (tailored.experience.length) {
    sections.push(`EXPERIENCE\n${tailored.experience.map((item) => [
      [item.title, item.company].filter(Boolean).join(' — '),
      item.dates,
      ...item.bullets.map((bullet) => `• ${bullet}`),
    ].filter(Boolean).join('\n')).join('\n\n')}`);
  }
  if (education.length) {
    sections.push(`EDUCATION\n${education.map((item) => [
      [item.degree, item.institution].filter(Boolean).join(' — '),
      item.years,
      item.grade,
    ].filter(Boolean).join('\n')).join('\n\n')}`);
  }
  if (tailored.projects.length) {
    sections.push(`PROJECTS\n${tailored.projects.map((item) => [
      item.name,
      item.tech.length ? `Technologies: ${item.tech.join(', ')}` : '',
      ...item.bullets.map((bullet) => `• ${bullet}`),
    ].filter(Boolean).join('\n')).join('\n\n')}`);
  }
  if (tailored.skills.length) sections.push(`SKILLS\n${tailored.skills.join(', ')}`);
  if (certifications.length) sections.push(`CERTIFICATIONS\n${certifications.map((item) => `• ${item}`).join('\n')}`);

  return sections.join('\n\n');
}

function ParsedStructuredData({
  parsed,
  activeTab,
  onChangeTab,
}: {
  parsed: ParsedResume;
  activeTab: ParsedSectionKey;
  onChangeTab: (tab: ParsedSectionKey) => void;
}) {
  const sections: Array<{ key: ParsedSectionKey; label: string; icon: LucideIcon; count: number }> = [
    { key: 'experience', label: 'Professional Experience', icon: Briefcase, count: parsed.experience.length },
    { key: 'skills', label: 'Skills', icon: Code2, count: parsed.skills.length },
    { key: 'projects', label: 'Projects', icon: FolderGit2, count: parsed.projects.length },
    { key: 'education', label: 'Education', icon: FileText, count: parsed.education?.length ?? 0 },
    { key: 'certifications', label: 'Certifications', icon: CheckCircle2, count: parsed.certifications?.length ?? 0 },
  ];

  return (
    <section className="w-full space-y-4" aria-labelledby="parsed-resume-heading">
      <h1 id="parsed-resume-heading" className="text-xl font-semibold text-primary">Parsed Structured Data</h1>

      <div role="tablist" aria-label="Parsed structured data sections" className="flex flex-wrap gap-2 border-b border-[var(--ca-border)] pb-3">
        {sections.map(({ key, label, icon: Icon, count }) => {
          const selected = activeTab === key;
          return (
            <button
              key={key}
              id={`parsed-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`parsed-panel-${key}`}
              onClick={() => onChangeTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${selected
                ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-accent-solid)] text-white'
                : 'border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary hover:border-[var(--ca-border-strong)] hover:text-primary'
              }`}
            >
              <Icon size={16} />
              <span>{label}</span>
              <span className={`rounded-md px-1.5 py-0.5 text-sm tabular-nums ${selected ? 'bg-white/20 text-white' : 'bg-[var(--ca-surface)] text-muted'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div id={`parsed-panel-${activeTab}`} role="tabpanel" aria-labelledby={`parsed-tab-${activeTab}`} className="space-y-3">
        {activeTab === 'experience' && (parsed.experience.length === 0 ? (
          <p className="text-sm text-muted">No professional experience extracted.</p>
        ) : parsed.experience.map((experience, index) => (
          <article key={`${experience.company}-${index}`} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 text-sm space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-primary">{experience.title}{experience.company ? ` — ${experience.company}` : ''}</h2>
              {experience.dates && <span className="text-muted">{experience.dates}</span>}
            </div>
            {experience.bullets.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-secondary">
                {experience.bullets.map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}
              </ul>
            )}
          </article>
        )))}

        {activeTab === 'skills' && (parsed.skills.length === 0 ? (
          <p className="text-sm text-muted">No skills extracted.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[22rem] border-collapse text-left text-sm">
                <thead className="bg-[var(--ca-surface-muted)] text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th scope="col" className="w-16 border-b border-[var(--ca-border)] px-4 py-3 font-semibold">#</th>
                    <th scope="col" className="border-b border-[var(--ca-border)] px-4 py-3 font-semibold">Skill</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.skills.map((skill, index) => (
                    <tr key={`${skill}-${index}`} className="odd:bg-[var(--ca-surface)] even:bg-[var(--ca-surface-muted)]/50">
                      <td className="border-b border-[var(--ca-border)] px-4 py-3 tabular-nums text-muted">{String(index + 1).padStart(2, '0')}</td>
                      <td className="border-b border-[var(--ca-border)] px-4 py-3 font-medium text-primary">{skill}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        {activeTab === 'projects' && (parsed.projects.length === 0 ? (
          <p className="text-sm text-muted">No projects extracted.</p>
        ) : parsed.projects.map((project, index) => (
          <article key={`${project.name}-${index}`} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 text-sm space-y-2">
            <h2 className="font-semibold text-primary">{project.name}</h2>
            {project.tech.length > 0 && <div className="flex flex-wrap gap-2">{project.tech.map((technology, techIndex) => <span key={`${technology}-${techIndex}`} className="rounded-md border border-[var(--ca-border)] bg-[var(--ca-surface)] px-2.5 py-1 text-sm text-secondary">{technology}</span>)}</div>}
            {project.bullets.length > 0 && <ul className="list-disc space-y-1 pl-5 text-secondary">{project.bullets.map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}</ul>}
          </article>
        )))}

        {activeTab === 'education' && ((parsed.education?.length ?? 0) === 0 ? (
          <p className="text-sm text-muted">No education details extracted.</p>
        ) : parsed.education?.map((education, index) => (
          <article key={`${education.institution}-${index}`} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 text-sm space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-primary">{education.degree}{education.institution ? ` — ${education.institution}` : ''}</h2>
              {education.years && <span className="text-muted">{education.years}</span>}
            </div>
            {education.grade && <p className="text-secondary">{education.grade}</p>}
          </article>
        )))}

        {activeTab === 'certifications' && ((parsed.certifications?.length ?? 0) === 0 ? (
          <p className="text-sm text-muted">No certifications extracted.</p>
        ) : (
          <ul className="space-y-2">
            {parsed.certifications?.map((certification, index) => (
              <li key={`${certification}-${index}`} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 text-sm font-medium text-primary">{certification}</li>
            ))}
          </ul>
        ))}

      </div>
    </section>
  );
}

type ResumeReportSection = 'overview' | 'feedback' | 'rewrites';

const RESUME_REPORT_SECTIONS: Array<{ key: ResumeReportSection; label: string; icon: LucideIcon }> = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'feedback', label: 'Section feedback', icon: ClipboardList },
  { key: 'rewrites', label: 'Bullet improvements', icon: FileText },
];

function AtsScoreRing({ score }: { score: number }) {
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const normalizedScore = Math.max(0, Math.min(100, score));
  const progress = (normalizedScore / 100) * circumference;

  return (
    <div role="img" aria-label={`ATS readiness score ${normalizedScore} out of 100`} className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--ca-border)" strokeWidth="9" />
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--ca-accent-solid)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${progress} ${circumference}`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tabular-nums text-primary">{normalizedScore}</span>
        <span className="text-sm text-muted">out of 100</span>
      </div>
    </div>
  );
}

function ResumeAnalysisView({
  analysis,
  analyzing,
  disabled,
  onAnalyze,
}: {
  analysis: ResumeAnalysis | null;
  analyzing: boolean;
  disabled: boolean;
  onAnalyze: () => void;
}) {
  const [activeSection, setActiveSection] = useState<ResumeReportSection>('overview');
  const sectionsToConsider = analysis?.missing_sections.filter((section) =>
    section.trim() && !EXCLUDED_MISSING_SECTION_RE.test(section),
  ) ?? [];

  return (
    <section className="w-full space-y-5" aria-labelledby="resume-analysis-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="resume-analysis-heading" className="text-3xl font-semibold tracking-tight text-primary lg:text-4xl">Resume ATS Report</h1>
          <p className="mt-2 text-sm text-secondary">Resume readiness and clear next steps for your summary, experience, projects, and skills.</p>
        </div>
        <button
          type="button"
          onClick={onAnalyze}
          disabled={disabled}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-60"
          style={{ backgroundColor: 'var(--ca-accent-solid)' }}
        >
          {analyzing ? <Loader2 size={16} className="animate-spin" /> : <Gauge size={16} />}
          <span>{analyzing ? 'Reviewing resume...' : analysis ? 'Refresh ATS review' : 'Run ATS review'}</span>
        </button>
      </div>

      <div role="tablist" aria-label="Resume ATS report sections" className="flex gap-1 overflow-x-auto border-b border-[var(--ca-border)]">
        {RESUME_REPORT_SECTIONS.map(({ key, label, icon: Icon }) => {
          const selected = activeSection === key;
          return (
            <button
              key={key}
              id={`resume-report-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="resume-report-active-panel"
              onClick={() => setActiveSection(key)}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${selected ? 'border-[var(--ca-accent-solid)] text-primary' : 'border-transparent text-muted hover:text-primary'}`}
            >
              <Icon size={17} />
              {label}
            </button>
          );
        })}
      </div>

      <section id="resume-report-active-panel" role="tabpanel" aria-labelledby={`resume-report-tab-${activeSection}`} className="min-h-[26rem]">
        {!analysis && (analyzing ? (
          <div role="status" className="flex min-h-[26rem] flex-col items-center justify-center gap-3 text-center">
            <Loader2 size={26} className="animate-spin text-[var(--ca-accent-solid)]" />
            <p className="text-sm font-medium text-primary">Reviewing your resume</p>
          </div>
        ) : (
          <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
            <h2 className="mb-2 text-lg font-semibold text-primary">Your report is ready to generate</h2>
            <p className="text-sm leading-relaxed text-secondary">Run an ATS review to get a score, prioritized improvements, section feedback, and stronger experience bullet suggestions based only on your resume.</p>
          </section>
        ))}

        {analysis && activeSection === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
              <section className="flex flex-wrap items-center justify-center gap-5 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 sm:justify-start lg:p-8">
                <AtsScoreRing score={analysis.ats_score} />
                <div className="max-w-sm space-y-2 text-center sm:text-left">
                  <div className="text-sm font-medium uppercase tracking-wide text-muted">ATS readiness</div>
                  <h2 className="text-xl font-semibold text-primary">{analysis.ats_score >= 80 ? 'Strong structure' : analysis.ats_score >= 60 ? 'Good foundation' : 'Room to improve'}</h2>
                  <p className="text-sm leading-relaxed text-secondary">A resume-only review of structure, clarity, and experience details.</p>
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
                <h2 className="mb-5 text-lg font-semibold text-primary">Top priorities</h2>
                {analysis.top_priorities.length > 0 ? (
                  <ol className="space-y-3 text-sm text-secondary">
                    {analysis.top_priorities.map((priority, index) => (
                      <li key={`${priority}-${index}`} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--ca-accent-solid)]/10 text-xs font-semibold text-[var(--ca-accent-solid)]">{index + 1}</span>
                        <span className="leading-relaxed">{priority}</span>
                      </li>
                    ))}
                  </ol>
                ) : <p className="text-sm text-muted">No priority changes were identified.</p>}
              </section>
            </div>

            {sectionsToConsider.length > 0 && (
              <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
                <h2 className="mb-4 text-lg font-semibold text-primary">Sections to consider adding</h2>
                <ul className="flex flex-wrap gap-2">
                  {sectionsToConsider.map((section, index) => <li key={`${section}-${index}`} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2 text-sm text-secondary">{section}</li>)}
                </ul>
              </section>
            )}
          </div>
        )}

        {analysis && activeSection === 'feedback' && (
          <div className="divide-y divide-[var(--ca-border)]">
            {analysis.section_feedback.length > 0 ? analysis.section_feedback.map((feedback, index) => (
              <article key={`${feedback.section}-${index}`} className="py-6 first:pt-0">
                <h2 className="text-lg font-semibold text-primary">{feedback.section}</h2>
                <div className="mt-4 space-y-4">
                  <section>
                    <h3 className="text-sm font-semibold text-amber-400">Needs attention</h3>
                    {feedback.issues.length > 0 ? <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-secondary">{feedback.issues.map((issue, issueIndex) => <li key={`${issue}-${issueIndex}`}>{issue}</li>)}</ul> : <p className="mt-2 text-sm text-secondary">No issues were identified.</p>}
                  </section>
                  <section>
                    <h3 className="text-sm font-semibold text-primary">Suggested improvements</h3>
                    {feedback.suggestions.length > 0 ? <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-secondary">{feedback.suggestions.map((suggestion, suggestionIndex) => <li key={`${suggestion}-${suggestionIndex}`}>{suggestion}</li>)}</ul> : <p className="mt-2 text-sm text-secondary">No specific change was suggested.</p>}
                  </section>
                </div>
              </article>
            )) : <p className="py-2 text-sm text-muted">No section-specific feedback is available for this report.</p>}
          </div>
        )}

        {analysis && activeSection === 'rewrites' && (
          analysis.bullet_rewrites.length > 0 ? (
            <div className="divide-y divide-[var(--ca-border)]">
              {analysis.bullet_rewrites.map((rewrite, index) => (
                <article key={`${rewrite.original}-${index}`} className="py-6 first:pt-0">
                  <div className="mb-4 text-xs font-medium uppercase tracking-wide text-muted">Experience bullet {index + 1}</div>
                  <div className="space-y-4">
                    <section>
                      <h2 className="text-sm font-semibold text-muted">Current</h2>
                      <p className="mt-1 text-sm leading-relaxed text-secondary">{rewrite.original}</p>
                    </section>
                    <section>
                      <h2 className="text-sm font-semibold text-primary">Suggested improvement</h2>
                      <p className="mt-1 text-sm leading-relaxed text-primary">{rewrite.improved}</p>
                    </section>
                  </div>
                  {rewrite.why && <p className="mt-3 text-sm leading-relaxed text-muted"><span className="font-semibold text-secondary">Why: </span>{rewrite.why}</p>}
                </article>
              ))}
            </div>
          ) : <p className="py-2 text-sm text-muted">No bullet rewrites were generated for this report.</p>
        )}
      </section>
    </section>
  );
}

export default function ResumeAnalyzer() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [resumes, setResumes] = useState<StoredResumeRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeParsedTab, setActiveParsedTab] = useState<ParsedSectionKey>('experience');
  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [tailorOpen, setTailorOpen] = useState(false);
  const [jobDescription, setJobDescription] = useState('');
  const [tailoredDraft, setTailoredDraft] = useState('');
  const [tailorError, setTailorError] = useState('');
  const [activeView, setActiveView] = useState<'parsed' | 'analysis'>('parsed');
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');

  const selected = resumes.find((resume) => resume.id === selectedId) ?? resumes[0] ?? null;

  useEffect(() => {
    let active = true;
    mockInterviewApi.listResumes()
      .then(({ resumes: savedResumes }) => {
        if (!active) return;
        setResumes(savedResumes);
        if (savedResumes[0]) setSelectedId(savedResumes[0].id);
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : 'Failed to load resumes.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => { active = false; };
  }, []);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Resume files must be 5 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const { resume } = await mockInterviewApi.uploadResume(file);
      setResumes((current) => [resume, ...current]);
      setSelectedId(resume.id);
      setActiveParsedTab('experience');
      setActiveView('parsed');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not parse resume.');
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyze = async () => {
    if (!selected || analyzing) return;
    setError('');
    setAnalyzing(true);
    try {
      const { resume } = await mockInterviewApi.analyzeResume(selected.id);
      setResumes((current) => current.map((item) => item.id === resume.id ? resume : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Resume analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleTailorResume = async () => {
    if (!selected || tailoring || jobDescription.trim().length < 30) return;
    setTailorError('');
    setTailoredDraft('');
    setTailoring(true);
    try {
      const { tailoredResume } = await mockInterviewApi.tailorResume(selected.id, jobDescription.trim());
      setTailoredDraft(formatTailoredResume(selected, tailoredResume));
    } catch (caught) {
      setTailorError(caught instanceof Error ? caught.message : 'Could not tailor this resume.');
    } finally {
      setTailoring(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (!selected || deleting) return;
    setError('');
    setDeleting(true);
    try {
      await mockInterviewApi.deleteResume(selected.id);
      const remaining = resumes.filter((resume) => resume.id !== selected.id);
      setResumes(remaining);
      setSelectedId(remaining[0]?.id ?? null);
      setActiveParsedTab('experience');
      setActiveView('parsed');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this resume.');
    } finally {
      setDeleting(false);
    }
  };

  if (selected) {
    return (
      <main className="page-content mx-auto w-full max-w-[1440px] space-y-5 px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            {resumes.length > 1 ? (
              <label className="sr-only" htmlFor="resume-picker">Select a resume</label>
            ) : null}
            {resumes.length > 1 ? (
              <select
                id="resume-picker"
                aria-label="Select a resume"
                value={selected.id}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  setActiveParsedTab('experience');
                  setActiveView('parsed');
                  setError('');
                  setTailorOpen(false);
                  setJobDescription('');
                  setTailoredDraft('');
                  setTailorError('');
                }}
                className="min-w-0 max-w-full rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm text-primary sm:max-w-md"
              >
                {resumes.map((resume) => <option key={resume.id} value={resume.id}>{resume.fileName}</option>)}
              </select>
            ) : (
              <span className="truncate text-sm text-secondary" title={selected.fileName}>{selected.fileName}</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTailorOpen((open) => !open);
                setTailorError('');
                setTailoredDraft('');
              }}
              disabled={uploading || deleting || tailoring}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-[var(--ca-surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Briefcase size={16} />
              <span>Tailor to a Job</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || deleting}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-[var(--ca-surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              <span>{uploading ? 'Adding...' : 'Add resume'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteSelected()}
              disabled={uploading || deleting}
              aria-label={`Delete ${selected.fileName}`}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-500/30 px-3 py-2 text-sm font-medium text-rose-400 transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              <span>{deleting ? 'Deleting...' : 'Delete'}</span>
            </button>
          </div>
        </div>
        {tailorOpen && (
          <section className="mb-4 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4 sm:p-5" aria-labelledby="resume-tailor-heading">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="resume-tailor-heading" className="font-semibold text-primary">Tailor this resume to a job</h2>
                <p className="mt-1 text-sm text-muted">Generate an editable draft without changing your saved resume or ATS report.</p>
              </div>
              <button
                type="button"
                onClick={() => setTailorOpen(false)}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:bg-[var(--ca-surface-muted)] hover:text-primary"
              >
                Close
              </button>
            </div>
            <label htmlFor="resume-job-description" className="mb-2 block text-sm font-medium text-primary">Job description</label>
            <textarea
              id="resume-job-description"
              value={jobDescription}
              onChange={(event) => {
                setJobDescription(event.target.value);
                setTailorError('');
                setTailoredDraft('');
              }}
              minLength={30}
              maxLength={8000}
              rows={5}
              required
              className="w-full resize-y rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2.5 text-sm text-primary placeholder:text-muted focus:border-[var(--ca-accent-solid)] focus:outline-none focus:ring-2 focus:ring-[var(--ca-accent-solid)]/20"
              placeholder="Paste the job description here (30–8,000 characters)."
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleTailorResume()}
                disabled={tailoring || jobDescription.trim().length < 30}
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-60"
                style={{ backgroundColor: 'var(--ca-accent-solid)' }}
              >
                {tailoring ? <Loader2 size={16} className="animate-spin" /> : <Briefcase size={16} />}
                <span>{tailoring ? 'Generating draft...' : 'Generate Tailored Draft'}</span>
              </button>
              <p className="text-xs text-muted">The draft is temporary. Copy it before leaving this page.</p>
            </div>
            {tailorError && <p role="alert" className="mt-3 text-sm text-rose-400">{tailorError}</p>}
            {tailoredDraft && (
              <div className="mt-5 border-t border-[var(--ca-border)] pt-4">
                <label htmlFor="tailored-resume-draft" className="mb-2 block text-sm font-semibold text-primary">Editable tailored resume</label>
                <textarea
                  id="tailored-resume-draft"
                  aria-label="Editable tailored resume"
                  value={tailoredDraft}
                  onChange={(event) => setTailoredDraft(event.target.value)}
                  rows={18}
                  className="w-full resize-y rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2.5 font-mono text-sm leading-relaxed text-primary focus:border-[var(--ca-accent-solid)] focus:outline-none focus:ring-2 focus:ring-[var(--ca-accent-solid)]/20"
                />
              </div>
            )}
          </section>
        )}
        {error && <p role="alert" className="mb-3 text-sm text-rose-400">{error}</p>}
        <div role="tablist" aria-label="Resume views" className="flex gap-1 overflow-x-auto border-b border-[var(--ca-border)]">
          <button
            type="button"
            role="tab"
            id="resume-view-tab-parsed"
            aria-selected={activeView === 'parsed'}
            aria-controls="resume-view-panel"
            onClick={() => setActiveView('parsed')}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${activeView === 'parsed' ? 'border-[var(--ca-accent-solid)] text-primary' : 'border-transparent text-muted hover:text-primary'}`}
          >
            <FileText size={17} />
            Parsed resume
          </button>
          <button
            type="button"
            role="tab"
            id="resume-view-tab-analysis"
            aria-selected={activeView === 'analysis'}
            aria-controls="resume-view-panel"
            onClick={() => setActiveView('analysis')}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${activeView === 'analysis' ? 'border-[var(--ca-accent-solid)] text-primary' : 'border-transparent text-muted hover:text-primary'}`}
          >
            <Gauge size={17} />
            ATS report{selected.analysis ? <span className="rounded-full bg-[var(--ca-surface-muted)] px-2 py-0.5 text-xs tabular-nums">{selected.analysis.ats_score}</span> : null}
          </button>
        </div>
        <section id="resume-view-panel" role="tabpanel" aria-labelledby={`resume-view-tab-${activeView}`} className="min-h-[26rem]">
          {activeView === 'parsed' ? (
            <ParsedStructuredData parsed={selected.parsed} activeTab={activeParsedTab} onChangeTab={setActiveParsedTab} />
          ) : (
            <ResumeAnalysisView
              analysis={selected.analysis}
              analyzing={analyzing}
              disabled={analyzing || uploading || deleting}
              onAnalyze={() => void handleAnalyze()}
            />
          )}
        </section>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="hidden"
          onChange={(event) => {
            void handleFileUpload(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </main>
    );
  }

  const openFilePicker = () => {
    if (!uploading) fileInputRef.current?.click();
  };

  return (
    <main className="page-content mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-[1440px] items-center justify-center px-4 py-6 sm:px-6 lg:px-8">
      {loadingList ? (
        <div role="status" aria-label="Loading resumes" className="flex items-center justify-center">
          <Loader2 size={28} className="animate-spin text-[var(--ca-accent-solid)]" />
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label="Drop your resume here or click to upload"
          onClick={openFilePicker}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openFilePicker();
            }
          }}
          onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            void handleFileUpload(event.dataTransfer.files?.[0]);
          }}
          className={`flex min-h-64 w-full max-w-2xl cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${isDragging
            ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-accent-solid)]/5'
            : 'border-[var(--ca-border)] bg-[var(--ca-surface)] hover:border-[var(--ca-border-strong)]'
          } ${uploading ? 'cursor-wait opacity-70' : ''}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            className="hidden"
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              void handleFileUpload(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          {uploading ? <Loader2 size={28} className="animate-spin text-[var(--ca-accent-solid)]" /> : <Upload size={28} className="text-muted" />}
          <p className="text-lg font-medium text-primary">{uploading ? 'Extracting and parsing your resume…' : 'Drop your resume here or click to upload'}</p>
          {!uploading && <p className="text-sm text-muted">PDF, DOCX, or TXT up to 5 MB</p>}
          {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        </div>
      )}
    </main>
  );
}
