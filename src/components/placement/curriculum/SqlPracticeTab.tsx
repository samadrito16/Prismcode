import React, { useEffect, useRef, useState } from 'react';
import { FocusedAiCoach } from '../../ai/FocusedAiCoach';
import {
  Code2,
  Database,
  Play,
  RotateCcw,
  Table,
  Terminal,
} from 'lucide-react';
import { SQL_PRACTICE_QUESTIONS } from '../../../data/placement/curriculum/sqlQuestions';
import { executeSqlChallenge, type SqlExecutionReport, type SqlTable } from '../../../services/clientExecution/sqlWasmRunner';
import { SqlResults, SqlSchemaExplorer } from '../../practical/SqlResults';

export default function SqlPracticeTab() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const activeQuestion = SQL_PRACTICE_QUESTIONS[selectedIdx];

  const [queries, setQueries] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const q of SQL_PRACTICE_QUESTIONS) {
      init[q.id] = q.starterQuery;
    }
    return init;
  });

  const [activeTab, setActiveTab] = useState<'schema' | 'output' | 'solution'>('schema');
  const [queryExecution, setQueryExecution] = useState<SqlExecutionReport>();
  const [tables, setTables] = useState<SqlTable[]>([]);
  const [previewError, setPreviewError] = useState('');
  const [runError, setRunError] = useState('');
  const [running, setRunning] = useState(false);
  const runId = useRef(0);
  const currentQuery = queries[activeQuestion.id] ?? activeQuestion.starterQuery;

  useEffect(() => {
    let active = true;
    setTables([]);
    setPreviewError('');
    executeSqlChallenge({ seedSql: activeQuestion.seedSql, referenceQuery: activeQuestion.expectedQuery })
      .then(report => { if (active) setTables(report.previews); })
      .catch(error => { if (active) setPreviewError(error.message); });
    return () => { active = false; runId.current++; };
  }, [activeQuestion]);

  const clearRun = () => {
    runId.current++;
    setQueryExecution(undefined);
    setRunError('');
    setRunning(false);
  };
  const handleQueryChange = (val: string) => {
    setQueries(prev => ({ ...prev, [activeQuestion.id]: val }));
  };
  const handleReset = () => {
    setQueries(prev => ({ ...prev, [activeQuestion.id]: activeQuestion.starterQuery }));
    clearRun();
  };
  const handleRunQuery = async () => {
    clearRun();
    const id = runId.current;
    setRunning(true);
    setActiveTab('output');
    try {
      const report = await executeSqlChallenge({ seedSql: activeQuestion.seedSql, hiddenSeedSql: activeQuestion.hiddenSeedSql,
        referenceQuery: activeQuestion.expectedQuery, query: currentQuery });
      if (id === runId.current) setQueryExecution(report);
    } catch (error) {
      if (id === runId.current) setRunError(error instanceof Error ? error.message : String(error));
    } finally {
      if (id === runId.current) setRunning(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Info */}
      <div
        className="rounded-xl border p-5"
        style={{
          borderColor: 'var(--ca-border)',
          backgroundColor: 'var(--ca-surface)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-500 border border-cyan-500/20">
              <Database size={14} strokeWidth={1.5} />
              <span>Campus SQL Query Arena</span>
            </div>
            <h2 className="mt-2 text-lg sm:text-xl font-medium text-primary">
              Relational Database Queries &amp; Schema Challenges
            </h2>
            <p className="mt-1 text-xs text-muted max-w-2xl">
              SQL questions tested during technical interview rounds at TCS Digital, Persistent Systems, Accenture, and Cognizant. Practice joins, aggregations, anti-joins, and ranking window functions.
            </p>
          </div>

          <div
            className="flex items-center gap-3 rounded-xl border p-2.5 text-xs text-muted"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface-muted)',
            }}
          >
            <span>Dialect:</span>
            <span className="font-medium text-primary font-mono">PostgreSQL</span>
          </div>
        </div>
      </div>

      {/* Main Split Interface */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Problem Selector & Details (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Question List Tabs */}
          <div
            className="rounded-xl border p-3 space-y-1.5"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface)',
            }}
          >
            <div className="text-xs font-medium text-muted px-2 py-1">
              Select SQL Challenge
            </div>
            {SQL_PRACTICE_QUESTIONS.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setSelectedIdx(idx);
                  clearRun();
                  setActiveTab('schema');
                }}
                style={{
                  backgroundColor: selectedIdx === idx ? 'var(--ca-surface-muted)' : 'transparent',
                  borderColor: selectedIdx === idx ? 'var(--ca-border)' : 'transparent',
                }}
                className={`w-full text-left rounded-lg border p-2.5 transition-colors flex items-center justify-between ${
                  selectedIdx === idx ? '' : 'hover:opacity-80'
                }`}
              >
                <div>
                  <div className="text-xs font-medium text-primary">{q.title}</div>
                  <div className="text-xs text-muted flex items-center gap-2 mt-0.5">
                    <span>{q.category}</span>
                    <span>&middot;</span>
                    <span className="text-blue-500">{q.companyTags[0]}</span>
                  </div>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                    q.difficulty === 'Easy'
                      ? 'text-emerald-500 bg-emerald-500/10'
                      : q.difficulty === 'Medium'
                      ? 'text-amber-500 bg-amber-500/10'
                      : 'text-rose-500 bg-rose-500/10'
                  }`}
                >
                  {q.difficulty}
                </span>
              </button>
            ))}
          </div>

          {/* Active Question Details */}
          <div
            className="rounded-xl border p-5 space-y-4"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface)',
            }}
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-cyan-500">
                  {activeQuestion.category}
                </span>
                <span className="text-xs text-muted">&middot;</span>
                <span className="text-xs font-medium text-muted">
                  Asked at {activeQuestion.companyTags.join(', ')}
                </span>
              </div>
              <h3 className="text-base font-medium text-primary mt-1">
                {activeQuestion.title}
              </h3>
            </div>

            <p className="text-xs text-muted leading-relaxed whitespace-pre-line">
              {activeQuestion.description}
            </p>
          </div>
        </div>

        {/* Right: Schema, Editor & Execution (7 cols) */}
        <div
          className="lg:col-span-7 rounded-xl border overflow-hidden flex flex-col"
          style={{
            borderColor: 'var(--ca-border)',
            backgroundColor: 'var(--ca-surface)',
          }}
        >
          {/* Top Switcher Tabs */}
          <div
            className="flex items-center justify-between border-b px-4 py-2"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface-muted)',
            }}
          >
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('schema')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeTab === 'schema'
                    ? 'btn-primary'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Table size={14} strokeWidth={1.5} />
                  <span>Schema &amp; Seed Data</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('output')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeTab === 'output'
                    ? 'btn-primary'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Terminal size={14} strokeWidth={1.5} />
                  <span>Query Output</span>
                  {queryExecution?.success && (
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('solution')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeTab === 'solution'
                    ? 'btn-primary'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Code2 size={14} strokeWidth={1.5} />
                  <span>Official Solution</span>
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                title="Reset Query"
                className="p-1.5 rounded-lg text-muted hover:text-primary transition-colors"
              >
                <RotateCcw size={14} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {activeTab === 'schema' && (
            <div className="max-h-[260px] overflow-auto border-b border-[var(--ca-border)] p-4">
              {previewError ? <p role="alert" className="text-xs text-rose-500">{previewError}</p>
                : tables.length ? <SqlSchemaExplorer tables={tables} /> : <p className="text-xs text-muted">Loading tables…</p>}
            </div>
          )}
          {activeTab === 'output' && (
            <div className="max-h-[330px] overflow-auto border-b border-[var(--ca-border)] p-4">
              {running && <p role="status" className="text-xs text-muted">Running SQL…</p>}
              {runError && <p role="alert" className="text-xs text-rose-500">{runError}</p>}
              {queryExecution && <SqlResults report={queryExecution} />}
              {!running && !runError && !queryExecution && <p className="text-xs text-muted">Run a query to see its output.</p>}
            </div>
          )}

          {/* Tab 3: Official Solution View */}
          {activeTab === 'solution' && (
            <div className="p-4 space-y-3 max-h-[260px] overflow-y-auto border-b text-xs" style={{ borderColor: 'var(--ca-border)' }}>
              <div className="font-medium text-primary flex items-center gap-1.5">
                <Code2 size={14} strokeWidth={1.5} className="text-muted" />
                <span>Canonical SQL Query</span>
              </div>
              <pre
                className="p-3 rounded-xl border font-mono text-xs overflow-x-auto text-primary"
                style={{
                  backgroundColor: 'var(--ca-canvas)',
                  borderColor: 'var(--ca-border)',
                }}
              >
                <code>{activeQuestion.expectedQuery}</code>
              </pre>
              <div className="text-muted leading-relaxed">
                <span className="font-medium text-primary">Explanation: </span>
                {activeQuestion.explanation}
              </div>
            </div>
          )}

          {/* SQL Editor Area */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-primary flex items-center gap-1.5">
                <Terminal size={14} strokeWidth={1.5} className="text-muted" />
                <span>Write Your SQL Query</span>
              </span>
              <span className="text-xs text-muted">Press Run Query to execute</span>
            </div>

            <textarea
                aria-label="SQL query"
              value={currentQuery}
              onChange={(e) => handleQueryChange(e.target.value)}
              rows={6}
              spellCheck={false}
              className="w-full rounded-xl border p-3 font-mono text-xs text-primary focus:outline-hidden focus:border-indigo-500 transition-colors leading-relaxed"
              style={{
                backgroundColor: 'var(--ca-canvas)',
                borderColor: 'var(--ca-border)',
              }}
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-muted">
                Tip: Use table aliases (e.g. <code className="text-primary font-mono">Employee e</code>) for clarity.
              </span>

              <button
                type="button"
                onClick={handleRunQuery}
                disabled={running || !currentQuery.trim()}
                className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium"
              >
                <Play size={14} strokeWidth={1.5} />
                <span>Run SQL Query</span>
              </button>
            </div>
            <FocusedAiCoach key={activeQuestion.id} mode="placement_practice" title="SQL Coach"
              language="sql" code={currentQuery}
              logs={JSON.stringify({
                question: activeQuestion.description,
                schema: activeQuestion.schemaTables.map(({ tableName, columns }) => ({ tableName, columns })),
                practiceResult: queryExecution?.error ?? (queryExecution?.success ? 'Query passed all datasets.' : undefined),
              })}
              actions={[{ label: 'Debug SQL query', prompt: 'Review this SQL practice query against the task and schema. The practice checker uses heuristics rather than executing SQL, so treat its messages as clues only.' }]} />
          </div>
        </div>
      </div>
    </div>
  );
}
