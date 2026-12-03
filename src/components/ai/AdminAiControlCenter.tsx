import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, BookOpenCheck, Flag, RefreshCw, Settings2, ShieldCheck } from 'lucide-react';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { adminAiService, cacheLabels, modeLabels, type AiAdminDashboard, type AiControls } from '../../services/adminAiService';
import type { AiMode } from '../../services/aiService';
import AdminAiReports from './AdminAiReports';
import AdminHintReview from './AdminHintReview';

const sections = [
  { id: 'usage', label: 'Usage & cost', icon: Activity },
  { id: 'controls', label: 'Runtime controls', icon: Settings2 },
  { id: 'hints', label: 'Hint review', icon: BookOpenCheck },
  { id: 'reports', label: 'Flagged sessions', icon: Flag },
] as const;
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6 });
const count = new Intl.NumberFormat();
const money = (microUsd: number) => usd.format(microUsd / 1_000_000);
const rate = (part: number, total: number) => total ? (100 * part / total).toFixed(1) + '%' : '—';
const featureLabel = (mode: string) => mode === 'safety_event' ? 'Safety event' : modeLabels[mode as AiMode] ?? mode;

export default function AdminAiControlCenter() {
  const [section, setSection] = useState<typeof sections[number]['id']>('usage');
  const dashboard = useAsyncResource(adminAiService.dashboard, null);
  const { retry } = dashboard;
  useEffect(() => {
    if (section !== 'usage' && section !== 'controls') return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') retry(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [retry, section]);

  return <section aria-labelledby="admin-ai-title" className="panel-card space-y-5 p-4 sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id="admin-ai-title" className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={18} strokeWidth={1.5} className="themed-link" /> AI Control Center</h2>
        <p className="mt-1 text-xs text-muted">Monitor coaching usage and manage what learners can access.</p>
      </div>
      {(section === 'usage' || section === 'controls') && <button type="button" className="btn-secondary text-xs" onClick={retry}>
        <RefreshCw size={13} /> Refresh telemetry
      </button>}
    </div>
    <div className="flex flex-wrap gap-2 border-b border-[var(--ca-border)] pb-3" role="group" aria-label="AI Control Center sections">
      {sections.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-pressed={section === id}
        className={section === id ? 'btn-primary text-xs' : 'btn-secondary text-xs'} onClick={() => setSection(id)}><Icon size={14} /> {label}</button>)}
    </div>
    {(section === 'usage' || section === 'controls') && <>
      {dashboard.error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">Telemetry update failed. {dashboard.error}</p>}
      {!dashboard.data && !dashboard.error && <p role="status" className="text-sm text-muted">Loading AI telemetry…</p>}
      {dashboard.data && (section === 'usage'
        ? <UsageDashboard dashboard={dashboard.data} />
        : <RuntimeControls dashboard={dashboard.data} refresh={retry} />)}
    </>}
    {section === 'hints' && <AdminHintReview />}
    {section === 'reports' && <AdminAiReports />}
  </section>;
}

function UsageDashboard({ dashboard }: { dashboard: AiAdminDashboard }) {
  const { summary, controls, recent, users, asOf } = dashboard;
  const { totalRequests, totalCostMicroUsd, todayCostMicroUsd, cachedInputTokens, cacheHits } = summary;
  const cap = controls.dailySpendCapMicroUsd;
  const capReached = todayCostMicroUsd >= cap;
  const lookupRequests = cacheHits.miss + cacheHits.exact_hit + cacheHits.semantic_hit;
  const byFeature = Object.entries(summary.byFeature).sort(([, left], [, right]) => right.requests - left.requests);
  const metrics: Array<{ title: string; value: string; detail: string }> = [
    { title: 'Spend today · UTC', value: money(todayCostMicroUsd), detail: capReached ? 'Cap reached · ' + money(cap) : 'Daily cap ' + money(cap) },
    { title: 'Recorded usage', value: count.format(totalRequests), detail: money(totalCostMicroUsd) + ' estimated total' },
    { title: 'Exact cache hit rate', value: rate(cacheHits.exact_hit, lookupRequests), detail: count.format(cacheHits.exact_hit) + ' hits' },
    { title: 'Semantic cache hit rate', value: rate(cacheHits.semantic_hit, lookupRequests), detail: count.format(cacheHits.semantic_hit) + ' hits' },
    { title: 'Prompt-cache read tokens', value: count.format(cachedInputTokens), detail: 'Reported by model providers' },
    { title: 'Escalation rate', value: rate(summary.escalationCount, totalRequests), detail: count.format(summary.escalationCount) + ' escalations' },
  ];
  return <section aria-label="AI usage and cost" className="space-y-4">
    <p className="text-xs text-muted">All recorded usage · Updated <time dateTime={asOf}>{new Date(asOf).toLocaleTimeString()}</time></p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {metrics.map(metric => <div key={metric.title} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-4 py-3">
        <h3 className="text-xs font-medium text-muted">{metric.title}</h3>
        <p className="mt-1 break-words text-xl font-semibold tabular-nums">{metric.value}</p>
        <p className="mt-1 text-xs text-muted">{metric.detail}</p>
      </div>)}
    </div>
    <div className="grid gap-3 xl:grid-cols-2">
      <UsageTable title="By mode" headings={['Mode', 'Records', 'Estimated cost']} rows={byFeature.map(([mode, row]) =>
        [featureLabel(mode), count.format(row.requests), money(row.costMicroUsd)])} />
      <UsageTable title="Users with the highest estimated cost" headings={['Account', 'Records', 'Estimated cost']}
        rows={users.map(row => [row.userId, count.format(row.requests), money(row.costMicroUsd)])} />
    </div>
    <UsageTable title="Recent requests" headings={['Time', 'Mode', 'Account', 'Provider', 'Cache', 'Estimated cost']}
      rows={recent.map(row => [new Date(row.createdAt).toLocaleString(), featureLabel(row.feature), row.userId, row.provider,
        cacheLabels[row.cacheStatus], money(row.costMicroUsd)])} />
  </section>;
}

function UsageTable({ title, headings, rows }: { title: string; headings: string[]; rows: ReactNode[][] }) {
  return <div className="min-w-0 overflow-x-auto rounded-xl border border-[var(--ca-border)]">
    <table className="w-full text-left text-xs">
      <caption className="px-3 py-3 text-left text-sm font-semibold">{title}</caption>
      <thead className="bg-[var(--ca-surface-muted)] text-muted"><tr>
        {headings.map(heading => <th scope="col" key={heading} className="px-3 py-2">{heading}</th>)}
      </tr></thead>
      <tbody className="divide-y divide-[var(--ca-border)]">
        {rows.length === 0 && <tr><td colSpan={headings.length} className="px-3 py-3 text-muted">No usage recorded.</td></tr>}
        {rows.map((row, index) => <tr key={index}>
          {row.map((value, column) => <td key={column} className="max-w-72 break-all px-3 py-2 tabular-nums">{value}</td>)}
        </tr>)}
      </tbody>
    </table>
  </div>;
}

function RuntimeControls({ dashboard, refresh }: { dashboard: AiAdminDashboard; refresh: () => void }) {
  const [saved, setSaved] = useState<AiControls>();
  const [capInput, setCapInput] = useState<string>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const controls = saved ?? dashboard.controls;
  const cap = capInput ?? String(controls.dailySpendCapMicroUsd / 1_000_000);
  const liveStatus = !dashboard.serverEnabled ? 'Disabled by server configuration'
    : !controls.globalEnabled ? 'Paused by an administrator'
    : dashboard.summary.todayCostMicroUsd >= controls.dailySpendCapMicroUsd ? 'Daily spend cap reached'
    : dashboard.providerAvailable ? 'Available' : 'No provider configured';
  useEffect(() => setSaved(undefined), [dashboard]);

  async function change(patch: Partial<AiControls>) {
    if (pending) return;
    setPending(true);
    setNotice(undefined);
    try {
      setSaved(await adminAiService.controls(patch));
      if (patch.dailySpendCapMicroUsd !== undefined) setCapInput(undefined);
      setNotice({ text: 'Runtime controls saved.' });
      refresh();
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Could not save runtime controls.', error: true });
    } finally { setPending(false); }
  }

  function saveCap(event: FormEvent) {
    event.preventDefault();
    const microUsd = Math.round(Number(cap) * 1_000_000);
    if (!/^\d+(?:\.\d{1,6})?$/.test(cap) || !Number.isSafeInteger(microUsd)) {
      setNotice({ text: 'Enter a nonnegative USD amount with up to six decimal places.', error: true });
      return;
    }
    void change({ dailySpendCapMicroUsd: microUsd });
  }

  return <section aria-labelledby="ai-runtime-title" className="space-y-4">
    <div>
      <h3 id="ai-runtime-title" className="text-sm font-semibold">Runtime controls</h3>
      <p className="mt-1 text-xs text-muted">Live generation · {liveStatus}</p>
    </div>
    {notice && <p role={notice.error ? 'alert' : 'status'}
      className={notice.error ? 'text-sm text-rose-600 dark:text-rose-300' : 'text-sm text-muted'}>{notice.text}</p>}
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-lg border border-[var(--ca-border)] p-3">
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" role="switch" checked={controls.globalEnabled} disabled={pending}
          onChange={event => void change({ globalEnabled: event.target.checked })} /> Live AI generation</label>
        <p className="mt-2 text-xs text-muted">Site Help and approved hints remain available when their modes are enabled.</p>
      </div>
      <form className="flex flex-wrap items-end gap-2 rounded-lg border border-[var(--ca-border)] p-3" onSubmit={saveCap}>
        <label className="text-xs font-semibold">Daily spend cap (USD)
          <input inputMode="decimal" value={cap} onChange={event => setCapInput(event.target.value)} disabled={pending} required
            className="mt-1 block max-w-40 rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm" />
        </label>
        <button type="submit" className="btn-secondary text-xs" disabled={pending || capInput === undefined}>Save cap</button>
      </form>
    </div>
    <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" disabled={pending}>
      <legend className="mb-2 text-sm font-semibold">AI modes</legend>
      {(Object.entries(modeLabels) as [AiMode, string][]).map(([mode, label]) =>
        <label key={mode} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--ca-border)] px-3 py-2 text-xs font-semibold">
          {label}
          <input type="checkbox" role="switch" checked={!controls.disabledModes[mode]}
            onChange={event => void change({ disabledModes: { [mode]: !event.target.checked } })} />
        </label>,
      )}
    </fieldset>
  </section>;
}
