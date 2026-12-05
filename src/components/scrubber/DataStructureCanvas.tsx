import type { HeapObject, TraceStep, VariableValue } from '../../types/scrubber';
import { adjacencyEntries, displayTraceValue, sameTraceValue, structureOf } from './traceStructures';

type DiagramNode = { id: string; label: string; x: number; y: number; active?: boolean };
type Edge = { from: string; to: string; cycle?: boolean };
const caption = { matrix: 'Matrix', linked_list: 'Linked list', binary_tree: 'Binary tree', graph: 'Adjacency graph' };
const label = (value?: VariableValue) => displayTraceValue(value).slice(0, 20);
const badge = 'rounded border px-2 py-1 border-[var(--ca-border)]';

function Diagram({ nodes, edges, width, height, title }: {
  nodes: DiagramNode[]; edges: Edge[]; width: number; height: number; title: string;
}) {
  const positions = new Map(nodes.map(node => [node.id, node]));
  return <div className="overflow-x-auto">
    <svg role="img" aria-label={title} width={width} height={height} className="max-w-none text-primary">
      {edges.map(({ from, to, cycle }, index) => {
        const a = positions.get(from), b = positions.get(to);
        if (!a || !b) return null;
        const run = b.x - a.x, rise = b.y - a.y;
        const angle = Math.atan2(rise, run);
        const end = { x: b.x - Math.cos(angle) * 29, y: b.y - Math.sin(angle) * 18 };
        const path = from === to
          ? 'M ' + (a.x + 8) + ' ' + (a.y - 14) + ' c 54 -32 69 30 22 18'
          : 'M ' + a.x + ' ' + a.y + ' L ' + end.x + ' ' + end.y;
        const arrow = from === to ? { x: a.x + 30, y: a.y + 4 } : end;
        const color = cycle ? '#f59e0b' : 'var(--ca-text-muted, #94a3b8)';
        return <g key={index}>
          <path d={path} fill="none" stroke={color} strokeDasharray={cycle ? '4 3' : undefined} />
          <path d="M -6 -4 L 0 0 L -6 4" fill="none" stroke={color}
            transform={'translate(' + arrow.x + ' ' + arrow.y + ') rotate(' + (from === to ? 195 : angle * 180 / Math.PI) + ')'} />
        </g>;
      })}
      {nodes.map(({ id, label: text, x, y, active }) => <g key={id} transform={'translate(' + x + ' ' + y + ')'}>
        <rect x="-27" y="-15" width="54" height="30" rx="8"
          fill={active ? 'var(--ca-accent-solid)' : 'var(--ca-surface)'} stroke={active ? 'var(--ca-accent-solid)' : 'var(--ca-border)'} />
        <text dominantBaseline="middle" textAnchor="middle" fontSize="10"
          fill={active ? 'var(--ca-accent-text)' : 'currentColor'}>{text.length > 8 ? text.slice(0, 7) + '…' : text}</text>
        <title>{text}{active ? ' (visited or changed)' : ''}</title>
      </g>)}
    </svg>
  </div>;
}

function nodesForChain(root: HeapObject, step: TraceStep, tree: boolean) {
  const nodes: DiagramNode[] = [], edges: Edge[] = [];
  const seen = new Set<string>();
  let cycle = false, clipped = false;
  const walk = (id: string, depth: number, slot: number, from?: string, ancestors = new Set<string>()) => {
    if (ancestors.has(id)) {
      cycle = true;
      if (from) edges.push({ from, to: id, cycle: true });
      return;
    }
    if (nodes.length >= 20 || tree && depth > 4) { clipped = true; return; }
    const item = step.heap[id];
    if (!item?.fields?.val) return;
    if (from) edges.push({ from, to: id });
    if (seen.has(id)) return;
    seen.add(id);
    const x = tree ? (slot + 0.5) * 1120 / (2 ** depth) : 35 + nodes.length * 80;
    nodes.push({ id, label: label(item.fields.val), x, y: tree ? 30 + depth * 60 : 48,
      active: step.changedHeapIds?.includes(id) });
    const path = new Set([...ancestors, id]);
    const next = tree ? ['left', 'right'] : ['next'];
    next.forEach((field, index) => {
      const ref = item.fields?.[field]?.refId;
      if (ref) walk(ref, depth + 1, 2 * slot + index, id, path);
    });
  };
  walk(root.id, 0, 0);
  const minX = Math.min(...nodes.map(node => node.x));
  const offset = minX - 32;
  nodes.forEach(node => { node.x -= offset; });
  return { nodes, edges, cycle, clipped, width: Math.max(80, ...nodes.map(node => node.x + 45)), height: Math.max(80, ...nodes.map(node => node.y + 25)) };
}

function graph(root: HeapObject, step: TraceStep) {
  const key = (value: VariableValue) => String(value.refId ?? value.value);
  const entries = adjacencyEntries(root);
  const neighbors = entries.flatMap(([source, target]) =>
    (step.heap[target.refId ?? '']?.items ?? []).map(item => ({ from: key(source), to: key(item) })));
  const all = [...new Set([...entries.map(([vertex]) => key(vertex)), ...neighbors.map(edge => edge.to)])];
  const ids = all.slice(0, 22);
  const visited = step.variables.visited ?? step.variables.seen;
  const store = step.heap[visited?.refId ?? ''];
  const flags = store?.items ?? [];
  const visit = new Set(flags.every(item => typeof item.value === 'boolean')
    ? flags.flatMap((item, index) => item.value ? [String(index)] : [])
    : flags.map(key));
  for (const [vertex, state] of store ? adjacencyEntries(store) : []) {
    if (state.value === true) visit.add(key(vertex));
  }
  const radius = Math.min(205, Math.max(55, ids.length * 10));
  const center = radius + 44;
  const nodes = ids.map((id, i) => {
    const angle = 2 * Math.PI * i / ids.length - Math.PI / 2;
    return { id, label: id, x: center + radius * Math.cos(angle), y: center + radius * Math.sin(angle), active: visit.has(id) };
  });
  return { nodes, edges: neighbors, width: center * 2, height: center * 2, clipped: all.length > ids.length };
}

export function DataStructureCanvas({ object, step, previous }: {
  object: HeapObject; step: TraceStep; previous?: TraceStep;
}) {
  const kind = structureOf(object, step.heap);
  if (!kind || kind === 'array') return null;
  if (kind === 'matrix') {
    const pointers = step.pointers.filter(pointer => pointer.targetHeapId === object.id);
    const row = pointers.find(item => ['i', 'row', 'r'].includes(item.name))?.index;
    const column = ['j', 'col', 'c'].map(name => step.variables[name]?.value).find(Number.isInteger);
    const col = typeof column === 'number' && column >= 0 ? column : undefined;
    return <div className="space-y-2">
      <h4 className="font-medium text-primary">{caption[kind]}</h4>
      <div className="overflow-auto">
        <table aria-label="Matrix" className="font-mono text-center border-separate border-spacing-1">
          <tbody>{object.items?.slice(0, 15).map((item, i) => {
            const current = step.heap[item.refId ?? ''];
            const before = previous?.heap[item.refId ?? ''];
            return <tr key={i}><th scope="row" className={i === row ? 'text-indigo-400' : 'text-muted'}>{i}</th>
              {current?.items?.slice(0, 20).map((cell, j) => {
                const active = i === row && j === col || col === undefined && i === row || row === undefined && j === col;
                const changed = previous && !sameTraceValue(cell, before?.items?.[j]);
                return <td key={j} title={active ? 'Active cell' : changed ? 'Changed cell' : undefined}
                  className={badge + (active ? ' ring-2 ring-indigo-400' : changed ? ' ring-1 ring-amber-400' : '')}>{label(cell)}</td>;
              })}
            </tr>;
          })}</tbody>
        </table>
      </div>
    </div>;
  }
  const layout = kind === 'graph' ? graph(object, step) : nodesForChain(object, step, kind === 'binary_tree');
  return <div className="space-y-2">
    <h4 className="font-medium text-primary">{caption[kind]}</h4>
    <Diagram {...layout} title={caption[kind]} />
    {'cycle' in layout && layout.cycle && <p className="text-amber-500">Cycle detected</p>}
    {layout.clipped && <p className="text-muted">Showing a portion of this structure.</p>}
  </div>;
}
