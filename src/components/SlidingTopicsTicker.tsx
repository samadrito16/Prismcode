import { Link } from 'react-router-dom';
import {
  Binary,
  Boxes,
  Code2,
  Compass,
  Cpu,
  Database,
  Flame,
  GitBranch,
  GitCommit,
  GitFork,
  GitMerge,
  Grid,
  HardDrive,
  Hash,
  Layers,
  Network,
  RotateCcw,
  Search,
  Share2,
  Sliders,
  Split,
  TrendingUp,
  Trophy,
  Workflow,
  Zap,
} from 'lucide-react';

interface TopicItem {
  id: string;
  name: string;
  icon: typeof Code2;
  link: string;
}

const row1Topics: TopicItem[] = [
  { id: 'two-pointers', name: 'Two pointers', icon: GitFork, link: '/mastery' },
  { id: 'sliding-window', name: 'Sliding window', icon: Split, link: '/mastery' },
  { id: 'dynamic-programming', name: 'Dynamic programming', icon: Boxes, link: '/problems' },
  { id: 'binary-search', name: 'Binary search', icon: Search, link: '/mastery' },
  { id: 'monotonic-stack', name: 'Monotonic stack', icon: Layers, link: '/mastery' },
  { id: 'trie', name: 'Trie & prefix trees', icon: Network, link: '/problems' },
  { id: 'top-k-heaps', name: 'Top K elements & heaps', icon: Trophy, link: '/mastery' },
  { id: 'fast-slow-pointers', name: 'Fast & slow pointers', icon: Compass, link: '/mastery' },
  { id: 'bit-manipulation', name: 'Bit manipulation', icon: Cpu, link: '/problems' },
  { id: 'in-place-linked-list', name: 'In-place linked lists', icon: Workflow, link: '/mastery' },
  { id: 'greedy', name: 'Greedy heuristics', icon: Flame, link: '/problems' },
  { id: 'math-modular', name: 'Modular arithmetic', icon: Hash, link: '/problems' },
  { id: 'kadanes-algorithm', name: "Kadane's algorithm", icon: TrendingUp, link: '/problems' },
  { id: 'interval-merge', name: 'Interval scheduling', icon: Sliders, link: '/mastery' },
  { id: 'string-hashing', name: 'String pattern matching', icon: Code2, link: '/problems' },
  { id: 'recursion-trees', name: 'Recursion state trees', icon: GitBranch, link: '/problems' },
];

const row2Topics: TopicItem[] = [
  { id: 'bfs', name: 'Breadth-first search (BFS)', icon: Share2, link: '/mastery' },
  { id: 'dfs', name: 'Depth-first search (DFS)', icon: GitCommit, link: '/mastery' },
  { id: 'hash-maps', name: 'Hash maps & sets', icon: Database, link: '/mastery' },
  { id: 'backtracking', name: 'Backtracking & recursion', icon: RotateCcw, link: '/problems' },
  { id: 'graph-topo', name: 'Graph topological sort', icon: GitBranch, link: '/problems' },
  { id: 'prefix-sums', name: 'Prefix sums & intervals', icon: Sliders, link: '/mastery' },
  { id: 'tree-traversals', name: 'Tree traversals', icon: Binary, link: '/problems' },
  { id: 'matrix-search', name: 'Matrix & 2D grid search', icon: Grid, link: '/problems' },
  { id: 'union-find', name: 'Union-find / Disjoint set', icon: GitMerge, link: '/problems' },
  { id: 'segment-trees', name: 'Segment tree queries', icon: Layers, link: '/problems' },
  { id: 'lru-cache', name: 'LRU cache system design', icon: HardDrive, link: '/workspace/two-sum' },
  { id: 'divide-conquer', name: 'Divide & conquer', icon: Zap, link: '/problems' },
  { id: 'shortest-path', name: "Dijkstra's shortest path", icon: Compass, link: '/problems' },
  { id: 'mst', name: 'Minimum spanning tree', icon: Workflow, link: '/problems' },
  { id: 'bitmask-dp', name: 'Bitmask dynamic programming', icon: Cpu, link: '/problems' },
  { id: 'fenwick-tree', name: 'Binary indexed tree', icon: Boxes, link: '/problems' },
];

function PillItem({ item, duplicate = false }: { item: TopicItem; duplicate?: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.link}
      tabIndex={duplicate ? -1 : undefined}
      aria-hidden={duplicate || undefined}
      className={`group apple-press overview-pill-hover inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium border text-secondary select-none shrink-0 whitespace-nowrap ${duplicate ? 'marquee-duplicate-item' : ''}`}
      style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}
    >
      <Icon
        size={14}
        strokeWidth={1.5}
        className="text-muted [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-primary transition-colors shrink-0"
      />
      <span>{item.name}</span>
    </Link>
  );
}

export default function SlidingTopicsTicker() {
  return (
    <section
      aria-label="Popular topics and algorithmic patterns"
      className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] w-screen max-w-[100vw] overflow-hidden py-2 space-y-2.5"
    >
      <div className="marquee-fade-mask w-full overflow-hidden">
        <div className="flex w-max animate-marquee-left gap-2.5 py-1">
          {row1Topics.map((item, idx) => (
            <PillItem key={`r1-a-${item.id}-${idx}`} item={item} />
          ))}
          {row1Topics.map((item, idx) => (
            <PillItem key={`r1-b-${item.id}-${idx}`} item={item} duplicate />
          ))}
        </div>

        <div className="flex w-max animate-marquee-right gap-2.5 py-1">
          {row2Topics.map((item, idx) => (
            <PillItem key={`r2-a-${item.id}-${idx}`} item={item} />
          ))}
          {row2Topics.map((item, idx) => (
            <PillItem key={`r2-b-${item.id}-${idx}`} item={item} duplicate />
          ))}
        </div>
      </div>
    </section>
  );
}
