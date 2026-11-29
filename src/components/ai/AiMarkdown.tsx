import { Fragment, useState } from 'react';

function inline(text: string) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
      return <code key={index} className="rounded bg-black/10 px-1 font-mono text-[0.92em]">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index} className="text-primary">{part.slice(2, -2)}</strong>;
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

function CodeBlock({ code }: { code: string }) {
  const [copyStatus, setCopyStatus] = useState('');
  return (
    <div className="rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)]">
      <div className="flex justify-end border-b border-[var(--ca-border)] px-2 py-1">
        <button type="button" className="btn-secondary text-[11px]" onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopyStatus('Copied');
          } catch {
            setCopyStatus('Copy unavailable');
          }
        }}>{copyStatus || 'Copy code'}</button>
      </div>
      <pre className="overflow-auto p-3 text-xs"><code>{code}</code></pre>
    </div>
  );
}

export function AiMarkdown({ text }: { text: string }) {
  const blocks = text.split(/^```[\w+-]*[ \t]*\n([\s\S]*?)^```[ \t]*$/gm);
  return (
    <div className="min-w-0 space-y-3 break-words text-sm leading-relaxed text-primary">
      {blocks.map((segment, index) => index % 2 === 1
        ? <CodeBlock key={index} code={segment.trimEnd()} />
        : segment.trim() && <div key={index} className="whitespace-pre-wrap">{inline(segment.trim())}</div>)}
    </div>
  );
}
