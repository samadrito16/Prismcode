import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor, { DiffEditor } from '@monaco-editor/react';
import { ArrowLeft, CheckCircle2, Lock, Play, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useEditorPreferences } from '../hooks/useEditorPreferences';
import { useAiInlineAutocomplete } from '../hooks/useAiInlineAutocomplete';
import { apiRequest } from '../lib/api';
import { projectsCatalog } from '../data/projects/projectsCatalog';
import { executeProjectSql } from '../services/clientExecution/sqlWasmRunner';
import { executeVfsTests } from '../services/clientExecution/vfsWorkerRunner';
import { filesForChecks, starterThrough, testEntry, withStarters, type Check, type GuidedProject,
  type Progress, type ProjectReview } from '../../backend/src/shared/projects/types';

const editorLanguages = ['typescript', 'javascript', 'sql'] as const;
const languageFor = (name: string) => name.endsWith('.ts') ? 'typescript' : name.endsWith('.sql') ? 'sql'
  : name.endsWith('.json') ? 'json' : 'javascript';
type ReviewResponse = { checks: Check[]; review: ProjectReview | null; progress?: Progress };
const editorField = 'rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-2 py-1 text-sm text-primary';

function Workbench({project}: {project: GuidedProject}) {
  const {theme} = useApp();
  const {preferences} = useEditorPreferences();
  const [progress,setProgress] = useState<Progress | null>(null);
  const [files,setFiles] = useState<Record<string,string>>({});
  const [active,setActive] = useState('');
  const [tabs,setTabs] = useState<string[]>([]);
  const [order,setOrder] = useState(0);
  const [deck,setDeck] = useState<'tests'|'diff'|'review'>('tests');
  const [checks,setChecks] = useState<Check[]>([]);
  const [report,setReport] = useState<ProjectReview>();
  const [status,setStatus] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState<'load'|'save'|'test'|'review'>();
  const [newFile,setNewFile] = useState('');
  const [dirty,setDirty] = useState(false);
  const pending = useRef<AbortController>();
  const url = '/projects/' + project.id;
  const unlocked = progress?.unlockedMilestone ?? 0;
  const milestone = project.milestones[order];
  const completed = unlocked >= project.milestones.length;
  const starters = starterThrough(project, unlocked);
  const readonly = Boolean(busy);
  const autocomplete = useAiInlineAutocomplete(editorLanguages, { enabled:preferences.aiAutocomplete, completionStyle:'single_line',fileName:active });

  useEffect(() => {
    const controller = new AbortController();
    pending.current = controller;
    setBusy('load');
    apiRequest<Progress|null>(url,{signal:controller.signal,silent:true}).then(value => {
      if (controller.signal.aborted) return;
      setProgress(value);
      const next = value?.unlockedMilestone ?? 0;
      const snapshot = withStarters(project,next,value?.filesSnapshot ?? {});
      const first = Object.keys(project.milestones[Math.min(next,project.milestones.length-1)].starterPatch).find(name => name !== 'index.ts') ?? Object.keys(snapshot)[0];
      setFiles(snapshot); setActive(first); setTabs([first]); setOrder(Math.min(next,project.milestones.length-1));
    }).catch((e:Error) => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) { pending.current = undefined; setBusy(undefined); } });
    return () => { pending.current?.abort(); };
  },[url,project]);
  useEffect(() => {
    if (!dirty) return;
    function warn(event:BeforeUnloadEvent) { event.preventDefault(); event.returnValue=''; }
    window.addEventListener('beforeunload',warn);
    return () => window.removeEventListener('beforeunload',warn);
  },[dirty]);

  function open(name:string) {
    setActive(name); setTabs(existing => existing.includes(name) ? existing : [...existing,name]);
  }
  function update(name:string,content:string) {
    setFiles(prev => ({...prev,[name]:content})); setDirty(true); setChecks([]); setStatus('');
  }
  function createFile() {
    const name = newFile.trim();
    const valid = /^[a-zA-Z0-9_-]+[a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_-]+[a-zA-Z0-9_.-]*)*\.(ts|js|json|sql)$/.test(name);
    const reserved = new Set(project.milestones.slice(unlocked+1).flatMap(step => Object.keys(step.starterPatch)));
    if (!valid || name.length > 160 || name === testEntry || reserved.has(name) || name in files || Object.keys(files).length >= 40
      || name.split('/').some(segment => ['constructor','prototype','__proto__'].includes(segment))) {
      setError('Use a unique project path ending in .ts, .js, .json, or .sql. Files for locked milestones are reserved.');
      return;
    }
    setError(''); update(name,name.endsWith('.json') ? '{}' : ''); open(name); setNewFile('');
  }
  async function run(action:'save'|'test'|'review') {
    if (busy || pending.current) return;
    setBusy(action); setError(''); setStatus('');
    const controller = new AbortController(); pending.current = controller;
    try {
      if (action === 'save') {
        const saved = await apiRequest<Progress>(url,{ method:'PUT',body:JSON.stringify({filesSnapshot:files}),signal:controller.signal });
        setProgress(saved); setDirty(false); setStatus('Draft saved.');
      } else if (action === 'test') {
        setDeck('tests'); setChecks([]);
        const results: Check[] = [];
        for (const step of project.milestones.slice(0,order+1)) {
          const batch = step.sql ? await executeProjectSql(step.sql,files) : await executeVfsTests(
            Object.entries(filesForChecks(step,files)).filter(([name]) => /\.(ts|js|json)$/.test(name))
              .map(([name,content]) => ({name,content,language:languageFor(name)})),testEntry,step.testScript);
          results.push(...batch.map(row => ({testId:row.testId ?? 'Integration check',passed:row.passed === true,error:row.error})));
          if (results.some(test => !test.passed)) break;
        }
        if (!controller.signal.aborted) setChecks(results);
      } else {
        setDeck('review'); setReport(undefined); setChecks([]);
        const result = await apiRequest<ReviewResponse>(url+'/review',{method:'POST',signal:controller.signal,
          body:JSON.stringify({filesSnapshot:files,milestoneId:milestone.id})});
        setChecks(result.checks); setReport(result.review ?? undefined);
        if (result.progress) {
          const next = result.progress.unlockedMilestone;
          const snapshot = withStarters(project,next,result.progress.filesSnapshot);
          setProgress(result.progress); setFiles(snapshot); setDirty(false);
          if (result.review?.passed) setStatus(next === project.milestones.length ? 'Project complete.' : 'Review passed. The next milestone is unlocked.');
        } else setStatus('Fix the failed integration checks before requesting another review.');
      }
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'The workspace request failed.'); }
    finally { if (pending.current === controller) { pending.current = undefined; setBusy(undefined); } }
  }

  const diffs = [...new Set([...Object.keys(starters),...Object.keys(files)])].filter(name => files[name] !== starters[name]);
  const currentReview = report ?? progress?.reviewReports.find(item => item.milestoneId === milestone.id);
  return <div className="mx-auto max-w-[1580px] space-y-4 px-4 py-5">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ca-border)] pb-3">
      <div className="space-y-1"><Link to="/projects" className="inline-flex gap-1 text-xs text-muted"><ArrowLeft size={14}/> Projects</Link>
        <h1 className="text-xl font-medium text-primary">{project.title}</h1></div>
      <span className="text-xs text-muted">{completed ? 'Project complete' : progress ? progress.completedMilestones.length + '/' + project.milestones.length + ' milestones complete' : project.stack}</span>
      <button type="button" className="btn-secondary text-xs" disabled={readonly || !active} onClick={() => void run('save')}><Save size={14}/> Save draft</button>
    </header>
    {status && <p role="status" className="text-sm text-primary">{status}</p>}
    {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
    <div className="grid items-start gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
      <aside className="space-y-4 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4">
        <h2 className="text-sm font-medium text-primary">Milestones</h2>
        <ol className="space-y-1">{project.milestones.map(step => <li key={step.id}>
          <button type="button" disabled={step.order>unlocked || readonly} aria-current={step.order===order?'step':undefined}
            className={'flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm '+(step.order===order?'bg-[var(--ca-surface-muted)] text-primary':'text-muted')}
            onClick={() => {setOrder(step.order);setChecks([]);setReport(undefined); open(Object.keys(step.starterPatch).find(name => name!=='index.ts') ?? active);}}>
            {step.order>unlocked ? <Lock size={14}/> : step.order<unlocked ? <CheckCircle2 size={14}/> : <span>{step.order+1}</span>}{step.title}
          </button>
        </li>)}</ol>
        <div className="space-y-2 border-t border-[var(--ca-border)] pt-3">
          <h2 className="text-sm font-medium text-primary">Files</h2>
          <ul className="space-y-1">{Object.keys(files).sort().map(name => <li key={name}>
            <button type="button" className="max-w-full truncate text-left font-mono text-xs text-primary" onClick={() => open(name)}>{name}</button>
          </li>)}</ul>
          <form className="flex gap-1" onSubmit={event => {event.preventDefault();createFile();}}>
            <input className={editorField+' min-w-0 flex-1'} aria-label="New file path" placeholder="src/file.ts" value={newFile} onChange={event => setNewFile(event.target.value)} />
            <button type="submit" className="btn-secondary px-2 text-xs" disabled={readonly || !active || !newFile.trim()}>Add</button>
          </form>
        </div>
        <div className="space-y-2 border-t border-[var(--ca-border)] pt-3">
          <h2 className="text-sm font-medium text-primary">Specification</h2>
          <p className="text-sm text-muted">{milestone.briefMarkdown}</p>
          <ul className="list-disc space-y-1 pl-4 text-xs text-muted">{milestone.reviewChecklist.map(item => <li key={item}>{item}</li>)}</ul>
        </div>
      </aside>
      <div className="min-w-0 space-y-4">
        <section aria-label="Project editor" className="overflow-hidden rounded-xl border border-[var(--ca-border)]">
          <div className="flex flex-wrap justify-between gap-2 bg-[var(--ca-surface)] px-2 py-2">
            <div className="flex max-w-full overflow-auto">{tabs.map(name => <button key={name} type="button" onClick={() => open(name)}
              aria-pressed={active===name} className={'px-2 py-1 font-mono text-xs '+(active===name?'text-primary':'text-muted')}>{name}</button>)}</div>
            <button type="button" className="btn-secondary text-xs" disabled={readonly || !active}
              onClick={() => { if (window.confirm('Reset this file to its starter content?')) update(active,starters[active] ?? ''); }}>Reset file</button>
          </div>
          {active ? <Editor height="420px" path={project.id+'/'+active} language={languageFor(active)} value={files[active]??''}
            onMount={autocomplete.onMount} onChange={value => { if (value !== undefined && value !== files[active]) update(active,value); }}
            theme={theme==='dark'?'vs-dark':'light'} options={{ariaLabel:'Project file editor',minimap:{enabled:false},
              inlineSuggest:autocomplete.inlineSuggest,suggest:autocomplete.suggest,readOnly:readonly,automaticLayout:true}} />
            : <p className="p-5 text-sm text-muted">{busy==='load'?'Loading workspace…':'No workspace loaded.'}</p>}
        </section>
        <section className="space-y-3 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4">
          <nav aria-label="Project tools" className="flex flex-wrap gap-2">
            {([['tests','Integration tests'],['diff','Starter diff'],['review','AI PR Reviewer']] as const).map(([id,label]) =>
              <button key={id} type="button" aria-pressed={deck===id} className={deck===id?'btn-primary text-xs':'btn-secondary text-xs'}
                onClick={() => setDeck(id)}>{label}</button>)}
          </nav>
          {deck==='tests' && <button className="btn-secondary text-xs" type="button" disabled={readonly || !active}
            onClick={() => void run('test')}><Play size={14}/> {busy==='test'?'Running…':'Run integration tests'}</button>}
          {deck==='diff' && (diffs.length ? <div className="space-y-3">{diffs.map(name => <details key={name}>
            <summary className="cursor-pointer font-mono text-sm text-primary">{name}</summary>
            <div className="mt-2 overflow-hidden rounded border border-[var(--ca-border)]">
              <DiffEditor height="240px" original={starters[name] ?? ''} modified={files[name] ?? ''}
                language={languageFor(name)} theme={theme==='dark'?'vs-dark':'light'}
                options={{ readOnly:true, renderSideBySide:true, minimap:{enabled:false},
                  originalAriaLabel:'Starter for '+name, modifiedAriaLabel:'Your work in '+name }} />
            </div>
          </details>)}</div> : <p className="text-sm text-muted">No changes from the starter.</p>)}
          {deck==='review' && <>
            <button type="button" className="btn-secondary text-xs" disabled={readonly || !active || order!==unlocked || completed}
              onClick={() => void run('review')}>{busy==='review'?'Verifying and reviewing…':'Submit for review · 8 AI credits if tests pass'}</button>
            {currentReview && <article className="space-y-2 text-sm text-primary"><h3 className="font-medium">{currentReview.passed?'Approved':'Changes requested'}</h3>
              <p>{currentReview.summary}</p><ul className="list-disc pl-4">{currentReview.findings.map((item,i) => <li key={i}>{item}</li>)}</ul></article>}
          </>}
          {deck!=='diff' && checks.length > 0 && <ul className="space-y-1 text-sm">{checks.map((check,index) => <li key={index}
            className={check.passed?'text-emerald-500':'text-rose-500'}>{check.passed?'Passed':'Failed'} · {check.testId}{check.error && ' · '+check.error}</li>)}</ul>}
        </section>
      </div>
    </div>
  </div>;
}

export default function ProjectWorkspace() {
  const {projectId} = useParams();
  const project = projectsCatalog.find(item => item.id === projectId);
  return project ? <Workbench key={project.id} project={project}/> : <main className="p-6"><h1>Project not found</h1><Link to="/projects">Back to Projects</Link></main>;
}
