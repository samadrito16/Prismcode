import { useState } from 'react';
import { Download, Flag, RefreshCw } from 'lucide-react';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { adminAiService, cacheLabels, modeLabels, type AiReport, type ReportStatus } from '../../services/adminAiService';
import type { AiMode } from '../../services/aiService';

const statuses: Record<ReportStatus, string> = {
  open: 'Open', reviewed: 'Reviewed', converted_to_test: 'Exported', dismissed: 'Dismissed',
};

export default function AdminAiReports() {
  const [status, setStatus] = useState<ReportStatus>('open');
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState('');
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const { data, status: loading, error, retry } = useAsyncResource(
    signal => adminAiService.reports(status, page, signal), { items: [], more: false }, [status, page],
  );

  async function act(report: AiReport, next: ReportStatus) {
    if (pending) return;
    setPending(report.id);
    setNotice(undefined);
    try {
      if (next === 'converted_to_test') {
        const fixture = await adminAiService.exportReport(report);
        const url = URL.createObjectURL(new Blob([JSON.stringify(fixture, null, 2) + '\n'], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'ai-eval-fixture.json';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setNotice({ text: 'Fixture template downloaded. Add a synthetic prompt and the expected behavior before using it in an evaluation.' });
      } else {
        await adminAiService.triage(report, next);
        setNotice({ text: 'Report moved to ' + statuses[next].toLowerCase() + '.' });
      }
      if (page > 1 && data.items.length === 1 && next !== status) setPage(page - 1);
      else retry();
    } catch (reason) {
      setNotice({ text: reason instanceof Error ? reason.message : 'Could not update the report.', error: true });
    } finally { setPending(''); }
  }

  return <section aria-labelledby="ai-report-title" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 id="ai-report-title" className="flex items-center gap-2 text-sm font-semibold"><Flag size={16} strokeWidth={1.5} /> Flagged sessions</h3>
        <p className="mt-1 text-xs text-muted">Review thumbs-down feedback and reports marked “AI got it wrong.”</p>
      </div>
      <div className="flex items-center gap-2">
        <label className="text-xs text-muted">Status <select className="rounded-md border border-[var(--ca-border)] bg-[var(--ca-surface)] px-2 py-1 text-primary"
          value={status} disabled={!!pending} onChange={event => { setStatus(event.target.value as ReportStatus); setPage(1); setNotice(undefined); }}>
          {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <button type="button" className="btn-secondary text-xs" onClick={retry} disabled={!!pending}><RefreshCw size={13} /> Refresh reports</button>
      </div>
    </div>
    {error && <p className="text-sm text-rose-600 dark:text-rose-300" role="alert">{error}</p>}
    {notice && <p className={notice.error ? 'text-sm text-rose-600 dark:text-rose-300' : 'text-sm text-muted'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {loading === 'loading' && <p className="text-sm text-muted" role="status">Loading reports…</p>}
    {loading === 'ready' && (data.items.length === 0 ? <p className="text-sm text-muted">No {statuses[status].toLowerCase()} reports.</p> :
      <ul className="grid gap-3 lg:grid-cols-2">
        {data.items.map(report => <li key={report.id} className="space-y-3 rounded-lg border border-[var(--ca-border)] p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold">{modeLabels[report.feature as AiMode] ?? report.feature}</h4>
              {report.problemId && <p className="break-all text-xs text-muted">{report.problemId}</p>}
            </div>
            <span className="text-xs font-medium text-muted">{report.rating === 'flag' ? 'Flagged' : 'Thumbs down'}</span>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm">{report.reason || 'No comment provided.'}</p>
          <dl className="space-y-1 text-xs text-muted">
            <div><dt className="inline font-semibold">Reported </dt><dd className="inline"><time dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString()}</time></dd></div>
            {report.usage && <>
              <div><dt className="inline font-semibold">Model </dt><dd className="inline">{report.usage.model} · {cacheLabels[report.usage.cacheStatus]}</dd></div>
              {report.usage.ruleIds.length > 0 && <div><dt className="inline font-semibold">Rules </dt><dd className="inline">{report.usage.ruleIds.join(', ')}</dd></div>}
              <div><dt className="inline font-semibold">Session </dt><dd className="inline break-all">{report.usage.sessionId ?? report.usageId}</dd></div>
            </>}
          </dl>
          <div className="flex flex-wrap gap-2">
            {report.status === 'open' && <button type="button" className="btn-secondary text-xs" disabled={!!pending} onClick={() => void act(report, 'reviewed')}>Mark reviewed</button>}
            {(report.status === 'open' || report.status === 'reviewed') && <button type="button" className="btn-secondary text-xs" disabled={!!pending} onClick={() => void act(report, 'dismissed')}>Dismiss</button>}
            {(report.status === 'dismissed' || report.status === 'reviewed') && <button type="button" className="btn-secondary text-xs" disabled={!!pending} onClick={() => void act(report, 'open')}>Reopen</button>}
            {report.status !== 'dismissed' && <button type="button" className="btn-secondary text-xs" disabled={!!pending}
              onClick={() => void act(report, 'converted_to_test')}><Download size={13} /> Export fixture template</button>}
          </div>
        </li>)}
      </ul>)}
    {(page > 1 || data.more) && <div className="flex items-center gap-3">
      <button type="button" className="btn-secondary text-xs" disabled={page === 1 || !!pending || loading === 'loading'} onClick={() => setPage(page - 1)}>Previous</button>
      <span className="text-xs text-muted">Page {page}</span>
      <button type="button" className="btn-secondary text-xs" disabled={!data.more || !!pending || loading !== 'ready'} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </section>;
}
