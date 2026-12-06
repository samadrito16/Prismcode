import { useId, useRef, useState, type PointerEvent } from 'react';
import { ArrowUpRight, Plus, Trash2 } from 'lucide-react';
import {
  calculateCapacity, edgeKinds, nodeKinds, type CapacityInputs, type SystemDesignCanvasState,
} from '../../../backend/src/shared/interview/types';

type Node = SystemDesignCanvasState['nodes'][number];
type Kind = Node['kind'];
const field = 'w-full rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-2.5 py-1.5 text-sm text-primary';
const WIDTH = 1040, HEIGHT = 600, NODE_WIDTH = 150, NODE_HEIGHT = 70;
const bound = (value: number, limit: number) => Math.round(Math.min(limit, Math.max(0, value)));
const metric = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 });
const capacityFields: { key: keyof CapacityInputs; label: string }[] = [
  { key: 'dailyUsers', label: 'Daily active users' }, { key: 'readsPerUser', label: 'Reads per user / day' },
  { key: 'writesPerUser', label: 'Writes per user / day' }, { key: 'payloadBytes', label: 'Bytes per operation' },
  { key: 'peakMultiplier', label: 'Peak traffic multiplier' },
];

export function SystemDesignCanvas({ value, onChange, readOnly = false }: {
  value: SystemDesignCanvasState; onChange: (value: SystemDesignCanvasState) => void; readOnly?: boolean;
}) {
  const [kind, setKind] = useState<Kind>('Service');
  const [selected, setSelected] = useState<string>();
  const [target, setTarget] = useState('');
  const [relation, setRelation] = useState<typeof edgeKinds[number]>('HTTP');
  const id = useId();
  const drag = useRef<{ id: string; x: number; y: number; startX: number; startY: number; pointer: number }>();
  const node = value.nodes.find(item => item.id === selected);
  const lookup = new Map(value.nodes.map(item => [item.id, item]));
  const capacity = calculateCapacity(value.capacity);

  function update(id: string, patch: Partial<Node>) {
    onChange({ ...value, nodes: value.nodes.map(item => item.id === id ? { ...item, ...patch } : item) });
  }
  function move(id: string, x: number, y: number) {
    update(id, { x: bound(x, WIDTH - NODE_WIDTH - 12), y: bound(y, HEIGHT - NODE_HEIGHT - 12) });
  }
  function add() {
    const next = crypto.randomUUID();
    const slot = value.nodes.length;
    onChange({ ...value, nodes: [...value.nodes, { id: next, kind, label: kind, sla: '', rps: '',
      x: 18 + slot % 5 * 175, y: 18 + Math.floor(slot / 5) * 66 }] });
    setSelected(next); setTarget('');
  }
  function startDrag(event: PointerEvent<HTMLButtonElement>, item: Node) {
    setSelected(item.id); setTarget('');
    if (readOnly || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: item.id, x: item.x, y: item.y, startX: event.clientX, startY: event.clientY, pointer: event.pointerId };
  }
  function connect() {
    if (!selected || !lookup.has(target) || target === selected || value.edges.length >= 72
      || value.edges.some(edge => edge.from === selected && edge.to === target && edge.kind === relation)) return;
    onChange({ ...value, edges: [...value.edges, { id: crypto.randomUUID(), from: selected, to: target, kind: relation }] });
  }

  return <div className="space-y-4">
    {!readOnly && <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-44 space-y-1 text-xs text-muted">
        <span>Component</span>
        <select aria-label="Component" className={field} value={kind} onChange={event => setKind(event.target.value as Kind)}>
          {nodeKinds.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      <button type="button" className="btn-secondary" disabled={value.nodes.length >= 36} onClick={add}><Plus size={15} /> Add component</button>
    </div>}
    <div className="overflow-auto rounded-xl border border-[var(--ca-border)]" aria-label="Architecture board">
      <div className="relative bg-[var(--ca-surface-muted)]"
        style={{ width: WIDTH, height: HEIGHT, backgroundImage: 'radial-gradient(var(--ca-border-strong) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
        <svg className="pointer-events-none absolute inset-0 h-full w-full text-muted" aria-hidden="true">
          <defs><marker id={id} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="currentColor" />
          </marker></defs>
          {value.edges.map(edge => {
            const from = lookup.get(edge.from), to = lookup.get(edge.to);
            if (!from || !to) return null;
            const x1 = from.x + NODE_WIDTH / 2, y1 = from.y + NODE_HEIGHT / 2;
            const tx = to.x + NODE_WIDTH / 2, ty = to.y + NODE_HEIGHT / 2;
            const dx = tx - x1, dy = ty - y1;
            const trim = Math.min(1, Math.min(NODE_WIDTH / 2 / (Math.abs(dx) || 1), NODE_HEIGHT / 2 / (Math.abs(dy) || 1)));
            const x2 = tx - dx * trim, y2 = ty - dy * trim;
            return <g key={edge.id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="1.8" markerEnd={`url(#${id})`} />
              <text x={(x1 + tx) / 2} y={(y1 + ty) / 2 - 5} textAnchor="middle" fontSize="11" fill="currentColor"
                stroke="var(--ca-surface-muted)" strokeWidth="4" paintOrder="stroke">{edge.kind}</text>
            </g>;
          })}
        </svg>
        {!value.nodes.length && <p className="px-4 pt-5 text-sm text-muted">Add a component to start your design.</p>}
        {value.nodes.map(item => <button key={item.id} type="button" aria-pressed={item.id === selected}
          aria-label={(item.label || item.kind) + (item.label && item.label !== item.kind ? ' · ' + item.kind : '')}
          className={'absolute flex touch-none select-none flex-col justify-center rounded-lg border px-3 text-left text-xs shadow-sm '
            + (selected === item.id ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface)] ring-1 ring-[var(--ca-accent-solid)] '
              : 'border-[var(--ca-border-strong)] bg-[var(--ca-surface)] ') + (readOnly ? '' : 'cursor-grab active:cursor-grabbing')}
          style={{ left: item.x, top: item.y, width: NODE_WIDTH, height: NODE_HEIGHT }}
          onClick={() => { setSelected(item.id); if (selected !== item.id) setTarget(''); }}
          onPointerDown={event => startDrag(event, item)}
          onPointerMove={event => {
            const active = drag.current;
            if (active?.pointer === event.pointerId && active.id === item.id) {
              move(item.id, active.x + event.clientX - active.startX, active.y + event.clientY - active.startY);
            }
          }}
          onLostPointerCapture={() => { drag.current = undefined; }}
          onKeyDown={event => {
            if (readOnly) return;
            const offset = ({ ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] } as Record<string, number[]>)[event.key];
            if (offset) { event.preventDefault(); move(item.id, item.x + offset[0], item.y + offset[1]); }
          }}>
          <span className="w-full truncate font-medium text-primary">{item.label || item.kind}</span>
          {item.label !== item.kind && <span className="w-full truncate text-muted">{item.kind}</span>}
          {(item.sla || item.rps) && <span className="w-full truncate text-muted">{[item.sla, item.rps].filter(Boolean).join(' · ')}</span>}
        </button>)}
      </div>
    </div>
    {node && <section aria-label="Component properties" className="space-y-3 rounded-xl border border-[var(--ca-border)] p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-primary">{node.kind}</h3>
        {!readOnly && <button type="button" className="btn-secondary text-xs" onClick={() => {
          onChange({ ...value, nodes: value.nodes.filter(item => item.id !== node.id),
            edges: value.edges.filter(edge => edge.from !== node.id && edge.to !== node.id) });
          setSelected(undefined);
        }}><Trash2 size={14} /> Remove component</button>}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {(['label', 'sla', 'rps'] as const).map((key, i) => <label key={key} className="space-y-1 text-xs text-muted">
          <span>{['Name', 'SLA / latency', 'Requests per second'][i]}</span>
          <input className={field} maxLength={key === 'label' ? 80 : 70} readOnly={readOnly}
            value={node[key]} onChange={event => update(node.id, { [key]: event.target.value })} />
        </label>)}
      </div>
      {!readOnly && value.nodes.length > 1 && <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <label className="space-y-1 text-xs text-muted"><span>Connect to</span><select aria-label="Connect to" className={field} value={target} onChange={event => setTarget(event.target.value)}>
          <option value="">Choose component</option>
          {value.nodes.filter(item => item.id !== node.id).map(item => <option key={item.id} value={item.id}>{item.label || item.kind}</option>)}
        </select></label>
        <label className="space-y-1 text-xs text-muted"><span>Connection type</span><select aria-label="Connection type" className={field} value={relation}
          onChange={event => setRelation(event.target.value as typeof relation)}>
          {edgeKinds.map(item => <option key={item}>{item}</option>)}
        </select></label>
        <button type="button" className="btn-secondary" disabled={!target || value.edges.length >= 72
          || value.edges.some(edge => edge.from === selected && edge.to === target && edge.kind === relation)}
          onClick={connect}><ArrowUpRight size={15} /> Connect</button>
      </div>}
      <ul className="space-y-1 text-xs text-muted">
        {value.edges.filter(edge => edge.from === node.id || edge.to === node.id).map(edge => <li className="flex items-center justify-between gap-2" key={edge.id}>
          <span>{lookup.get(edge.from)?.label} → {lookup.get(edge.to)?.label} · {edge.kind}</span>
          {!readOnly && <button type="button" className="btn-secondary text-xs" aria-label={'Remove ' + edge.kind + ' connection'}
            onClick={() => onChange({ ...value, edges: value.edges.filter(item => item.id !== edge.id) })}><Trash2 size={13} /></button>}
        </li>)}
      </ul>
    </section>}
    <details className="rounded-xl border border-[var(--ca-border)] p-4" open>
      <summary className="cursor-pointer text-sm font-medium text-primary">Capacity calculator</summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {capacityFields.map(({ key, label }) => <label key={key} className="space-y-1 text-xs text-muted">
          <span>{label}</span><input className={field} type="number" min={key === 'peakMultiplier' ? 1 : 0}
            max={key === 'peakMultiplier' ? 100 : 1e12} step="any" readOnly={readOnly} value={value.capacity[key]}
            onChange={event => {
              const next = event.target.valueAsNumber;
              if (Number.isFinite(next)) onChange({ ...value, capacity: { ...value.capacity,
                [key]: Math.max(key === 'peakMultiplier' ? 1 : 0, Math.min(key === 'peakMultiplier' ? 100 : 1e12, next)) } });
            }} />
        </label>)}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {[
          ['Read QPS · avg / peak', metric.format(capacity.readQps) + ' / ' + metric.format(capacity.peakReadQps)],
          ['Write QPS · avg / peak', metric.format(capacity.writeQps) + ' / ' + metric.format(capacity.peakWriteQps)],
          ['Storage / year', metric.format(capacity.storageBytesPerYear) + ' bytes'],
          ['Peak bandwidth', metric.format(capacity.peakBandwidthBitsPerSecond) + ' bit/s'],
        ].map(([label, result]) => <div className="rounded-lg bg-[var(--ca-surface-muted)] p-2" key={label}>
          <dt className="text-muted">{label}</dt><dd className="mt-1 font-mono text-primary">{result}</dd>
        </div>)}
      </dl>
    </details>
  </div>;
}
