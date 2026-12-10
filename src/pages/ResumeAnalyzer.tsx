import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Briefcase,
  CheckCircle2,
  Code2,
  FileText,
  FolderGit2,
  GraduationCap,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import HubHeader from '../components/ui/HubHeader';
import { mockInterviewApi, type StoredResumeRecord } from '../lib/mockInterviewApi';

type ParsedSectionKey = 'experience' | 'skills' | 'projects' | 'education' | 'certifications';

export default function ResumeAnalyzer() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [resumes, setResumes] = useState<StoredResumeRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rawTextDraft, setRawTextDraft] = useState('');
  const [editingText, setEditingText] = useState(false);
  const [showParsedData, setShowParsedData] = useState(true);
  const [activeParsedTab, setActiveParsedTab] = useState<ParsedSectionKey>('experience');
  const [isDragging, setIsDragging] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [savingText, setSavingText] = useState(false);
  const [error, setError] = useState('');

  const selected = resumes.find((r) => r.id === selectedId) ?? resumes[0] ?? null;

  useEffect(() => {
    let active = true;
    mockInterviewApi
      .listResumes()
      .then((data) => {
        if (!active) return;
        setResumes(data.resumes);
        if (data.resumes[0]) {
          setSelectedId(data.resumes[0].id);
          setRawTextDraft(data.resumes[0].rawText);
          setShowParsedData(!data.resumes[0].analysis);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load resumes.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectResume = (r: StoredResumeRecord) => {
    setSelectedId(r.id);
    setRawTextDraft(r.rawText);
    setEditingText(false);
    setShowParsedData(!r.analysis);
    setActiveParsedTab('experience');
    setError('');
  };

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
      setResumes((prev) => [resume, ...prev]);
      selectResume(resume);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse resume.');
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyze = async () => {
    if (!selected) return;
    setError('');
    setShowParsedData(false);
    setAnalyzing(true);
    try {
      const { resume } = await mockInterviewApi.analyzeResume(selected.id);
      setResumes((prev) => prev.map((r) => (r.id === resume.id ? resume : r)));
    } catch (err) {
      setShowParsedData(!selected.analysis);
      setError(err instanceof Error ? err.message : 'Resume analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveRawText = async () => {
    if (!selected) return;
    setError('');
    setSavingText(true);
    try {
      const { resume } = await mockInterviewApi.updateResumeText(selected.id, rawTextDraft);
      setResumes((prev) => prev.map((r) => (r.id === resume.id ? resume : r)));
      setEditingText(false);
      setShowParsedData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to re-parse resume text.');
    } finally {
      setSavingText(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      await mockInterviewApi.deleteResume(id);
      const remaining = resumes.filter((r) => r.id !== id);
      setResumes(remaining);
      if (selectedId === id) {
        if (remaining[0]) selectResume(remaining[0]);
        else {
          setSelectedId(null);
          setShowParsedData(true);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete resume.');
    }
  };

  return (
    <div className="page-content w-full px-0 pb-8 pt-2 space-y-5">
      <HubHeader
        title="Resume Analyzer"
        description="Review your resume’s ATS readiness, extracted details, and focused improvement suggestions."
      />

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-400">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left column: Upload & Saved Resumes */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:col-span-3 lg:self-start">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFileUpload(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-4 text-center transition-colors ${
              isDragging
                ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-accent-solid)]/5'
                : 'border-[var(--ca-border)] bg-[var(--ca-surface)] hover:border-[var(--ca-border-strong)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              className="hidden"
              onChange={(e) => {
                void handleFileUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 size={24} className="animate-spin text-[var(--ca-accent-solid)]" />
                <p className="text-sm font-medium text-primary">Extracting & parsing resume...</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-2">
                <Upload size={24} className="text-muted" />
                <p className="text-sm font-medium text-primary">Drop your resume here or click to upload</p>
                <p className="text-xs text-muted">PDF, DOCX, or TXT up to 5 MB</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-primary">Uploaded Resumes</h2>
            {loadingList ? (
              <p className="text-xs text-muted">Loading...</p>
            ) : resumes.length === 0 ? (
              <p className="text-xs text-muted">No resumes uploaded yet.</p>
            ) : (
              <div className="space-y-2">
                {resumes.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                      selected?.id === r.id
                        ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface-muted)]'
                        : 'border-[var(--ca-border)] hover:border-[var(--ca-border-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectResume(r)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                    >
                      <FileText size={16} className="shrink-0 text-muted" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-primary">{r.fileName}</div>
                        <div className="text-xs text-muted">
                          {r.analysis ? `ATS ${r.analysis.ats_score}/100` : 'Parsed'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(r.id)}
                      aria-label={`Delete ${r.fileName}`}
                      className="p-1.5 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Analysis & Parsed Data */}
        <div className="space-y-4 lg:col-span-9">
          {!selected ? (
            <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-10 text-center text-sm text-muted">
              Upload a resume to review its extracted details and run an ATS readiness analysis.
            </div>
          ) : (
            <>
              {/* Resume actions */}
              <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-primary">{selected.parsed.name || selected.fileName}</h2>
                    <p className="text-xs text-muted">
                      {selected.parsed.experience.length} roles · {selected.parsed.projects.length} projects · {selected.parsed.skills.length} skills
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingText((v) => !v)}
                      className="rounded-xl border border-[var(--ca-border)] px-3 py-2 text-xs font-medium text-secondary hover:border-[var(--ca-border-strong)]"
                    >
                      {editingText ? 'Cancel Edit' : 'Fix Extracted Text'}
                    </button>
                    {selected.analysis && (
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={() => setShowParsedData((current) => !current)}
                        className="rounded-xl border border-[var(--ca-border)] px-3 py-2 text-xs font-medium text-secondary hover:border-[var(--ca-border-strong)] disabled:opacity-60"
                      >
                        {showParsedData ? 'View ATS Results' : 'View Parsed Data'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void handleAnalyze()}
                      className="apple-press inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
                      style={{ backgroundColor: 'var(--ca-accent-solid)' }}
                    >
                      {analyzing && <Loader2 size={14} className="animate-spin" />}
                      <span>{selected.analysis ? 'Re-run Analysis' : 'Run Resume Analysis'}</span>
                    </button>
                  </div>
                </div>

                {editingText && (
                  <div className="space-y-2 pt-2 border-t border-[var(--ca-border)]">
                    <label className="block text-xs font-medium text-secondary">
                      Extracted Resume Text (edit if your PDF layout scrambled columns, then save to re-parse)
                    </label>
                    <textarea
                      value={rawTextDraft}
                      onChange={(e) => setRawTextDraft(e.target.value)}
                      rows={8}
                      className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-xs font-mono text-primary focus:outline-none focus:border-[var(--ca-accent-solid)]"
                    />
                    <button
                      type="button"
                      disabled={savingText}
                      onClick={() => void handleSaveRawText()}
                      className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2 text-xs font-medium text-primary hover:border-[var(--ca-border-strong)]"
                    >
                      {savingText ? 'Re-parsing...' : 'Save & Re-parse'}
                    </button>
                  </div>
                )}

              </div>

              {/* Analysis Output */}
              {selected.analysis && !showParsedData && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4">
                    <div className="text-sm font-medium text-secondary">ATS Readiness Score</div>
                    <div className="text-3xl font-semibold text-primary tabular-nums">
                      {selected.analysis.ats_score}
                      <span className="text-base text-muted">/100</span>
                    </div>
                  </div>

                  {/* Top Priorities */}
                  <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-primary">Top Priorities</h3>
                    <ul className="space-y-2 text-sm text-secondary">
                      {selected.analysis.top_priorities.map((p, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--ca-accent-solid)]" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Bullet Rewrites */}
                  {selected.analysis.bullet_rewrites.length > 0 && (
                    <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4 space-y-3">
                      <h3 className="text-sm font-semibold text-primary">Suggested Bullet Rewrites</h3>
                      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
                        {selected.analysis.bullet_rewrites.map((b, i) => (
                          <div key={i} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 space-y-2 text-xs">
                            <div><span className="font-semibold text-rose-400">Before:</span> <span className="text-muted">{b.original}</span></div>
                            <div><span className="font-semibold text-emerald-400">After:</span> <span className="text-primary">{b.improved}</span></div>
                            <div className="text-secondary"><span className="font-semibold">Why:</span> {b.why}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Section Feedback */}
                  {selected.analysis.section_feedback.length > 0 && (
                    <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4 space-y-3">
                      <h3 className="text-sm font-semibold text-primary">Section-by-Section Feedback</h3>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                        {selected.analysis.section_feedback.map((sf, i) => (
                          <div key={i} className="rounded-xl border border-[var(--ca-border)] p-4 space-y-2 text-xs">
                            <div className="font-semibold text-primary">{sf.section}</div>
                            {sf.issues.length > 0 && (
                              <ul className="list-disc pl-4 text-rose-400 space-y-1">
                                {sf.issues.map((iss, j) => <li key={j}>{iss}</li>)}
                              </ul>
                            )}
                            {sf.suggestions.length > 0 && (
                              <ul className="list-disc pl-4 text-secondary space-y-1">
                                {sf.suggestions.map((sug, j) => <li key={j}>{sug}</li>)}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!showParsedData && !selected.analysis && analyzing && (
                <div role="status" className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-8 text-center">
                  <Loader2 size={24} className="animate-spin text-[var(--ca-accent-solid)]" />
                  <div>
                    <p className="text-sm font-semibold text-primary">Analyzing your resume</p>
                    <p className="mt-1 text-xs text-muted">Checking ATS readiness and preparing focused improvements…</p>
                  </div>
                </div>
              )}

              {/* Parsed Resume Preview */}
              {showParsedData && (
              <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-primary">Parsed Structured Data</h3>
                  <span className="text-[11px] text-muted">Contact & social info excluded</span>
                </div>

                <div
                  role="tablist"
                  aria-label="Parsed structured data sections"
                  className="flex flex-wrap gap-2 border-b border-[var(--ca-border)] pb-3"
                >
                  {(
                    [
                      {
                        key: 'experience',
                        label: 'Professional Experience',
                        icon: Briefcase,
                        count: selected.parsed.experience.length,
                      },
                      {
                        key: 'skills',
                        label: 'Skills',
                        icon: Code2,
                        count: selected.parsed.skills.length,
                      },
                      {
                        key: 'projects',
                        label: 'Projects',
                        icon: FolderGit2,
                        count: selected.parsed.projects.length,
                      },
                      {
                        key: 'education',
                        label: 'Education',
                        icon: GraduationCap,
                        count: selected.parsed.education.length,
                      },
                      {
                        key: 'certifications',
                        label: 'Certifications',
                        icon: Award,
                        count: selected.parsed.certifications.length,
                      },
                    ] as Array<{
                      key: ParsedSectionKey;
                      label: string;
                      icon: typeof Briefcase;
                      count?: number;
                    }>
                  ).map((section) => {
                    const isActive = activeParsedTab === section.key;
                    const Icon = section.icon;
                    return (
                      <button
                        key={section.key}
                        id={`parsed-tab-${section.key}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-controls={`parsed-panel-${section.key}`}
                        onClick={() => setActiveParsedTab(section.key)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                          isActive
                            ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-accent-solid)] text-white'
                            : 'border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary hover:border-[var(--ca-border-strong)] hover:text-primary'
                        }`}
                      >
                        <Icon size={13} />
                        <span>{section.label}</span>
                        {section.count !== undefined && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                              isActive ? 'bg-white/20 text-white' : 'bg-[var(--ca-surface)] text-muted'
                            }`}
                          >
                            {section.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div
                  id={`parsed-panel-${activeParsedTab}`}
                  role="tabpanel"
                  aria-labelledby={`parsed-tab-${activeParsedTab}`}
                  className="pt-1"
                >
                  {activeParsedTab === 'experience' && (
                    selected.parsed.experience.length === 0 ? (
                      <p className="text-xs text-muted">No professional experience extracted.</p>
                    ) : (
                      <div className="space-y-3">
                        {selected.parsed.experience.map((exp, i) => (
                          <div key={i} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3.5 text-xs space-y-1.5">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="font-semibold text-primary">
                                {exp.title}{exp.company ? ` — ${exp.company}` : ''}
                              </span>
                              {exp.dates && <span className="text-muted">{exp.dates}</span>}
                            </div>
                            {exp.bullets.length > 0 && (
                              <ul className="list-disc pl-4 text-secondary space-y-1">
                                {exp.bullets.map((b, j) => <li key={j}>{b}</li>)}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )
                  )}

                  {activeParsedTab === 'skills' && (
                    selected.parsed.skills.length === 0 ? (
                      <p className="text-xs text-muted">No skills extracted.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {selected.parsed.skills.map((s, i) => (
                          <span key={i} className="rounded-md border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-2.5 py-1 text-xs text-secondary">
                            {s}
                          </span>
                        ))}
                      </div>
                    )
                  )}

                  {activeParsedTab === 'projects' && (
                    selected.parsed.projects.length === 0 ? (
                      <p className="text-xs text-muted">No projects extracted.</p>
                    ) : (
                      <div className="space-y-3">
                        {selected.parsed.projects.map((proj, i) => (
                          <div key={i} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3.5 text-xs space-y-2">
                            <div className="font-semibold text-primary">{proj.name}</div>
                            {proj.tech.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {proj.tech.map((t, j) => (
                                  <span key={j} className="rounded-md border border-[var(--ca-border)] bg-[var(--ca-surface)] px-2 py-0.5 text-[11px] text-secondary">
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}
                            {proj.bullets.length > 0 && (
                              <ul className="list-disc pl-4 text-secondary space-y-1">
                                {proj.bullets.map((b, j) => <li key={j}>{b}</li>)}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )
                  )}

                  {activeParsedTab === 'education' && (
                    selected.parsed.education.length === 0 ? (
                      <p className="text-xs text-muted">No education extracted.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {selected.parsed.education.map((edu, i) => (
                          <div key={i} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3.5 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                            <span className="font-medium text-primary">
                              {edu.degree}{edu.institution ? ` — ${edu.institution}` : ''}
                              {edu.grade ? ` (${edu.grade})` : ''}
                            </span>
                            {edu.years && <span className="text-muted">{edu.years}</span>}
                          </div>
                        ))}
                      </div>
                    )
                  )}

                  {activeParsedTab === 'certifications' && (
                    selected.parsed.certifications.length === 0 ? (
                      <p className="text-xs text-muted">No certifications extracted.</p>
                    ) : (
                      <ul className="list-disc pl-4 text-xs text-secondary space-y-1.5">
                        {selected.parsed.certifications.map((c, i) => <li key={i}>{c}</li>)}
                      </ul>
                    )
                  )}

                </div>
              </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
