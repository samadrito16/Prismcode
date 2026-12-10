import type { LearningPath } from '../services';
import type { Problem } from '../types';

export interface AiSuggestion {
  id: string;
  label: string;
  category: 'Concept' | 'Problem' | 'Path' | 'Feature';
  prompt: string;
}

interface CuratedEntry {
  id: string;
  label: string;
  category: AiSuggestion['category'];
  keywords: string;
  prompt: string;
}

const STOP_WORDS = new Set([
  'what', 'whats', 'is', 'are', 'was', 'were', 'the', 'a', 'an', 'how', 'does', 'do', 'did',
  'can', 'could', 'would', 'should', 'explain', 'tell', 'me', 'about', 'please', 'define',
  'why', 'when', 'where', 'which', 'who', 'to', 'use', 'of', 'in', 'on', 'for', 'with', 'vs',
  'versus', 'between', 'difference', 'work', 'works', 'working', 'i', 'my',
]);

const OFF_TOPIC_REGEX =
  /\b(cricket|ipl|football|soccer|nba|nfl|fifa|tennis|match score|live score|batting|bowling|wicket|weather|forecast|temperature|rain today|recipe|cook|biryani|pizza|movie|bollywood|hollywood|celebrity|horoscope|astrology|zodiac|election|president|prime minister|stock price|share price|bitcoin price|forex|betting|casino)\b/i;

export function isClearlyOffTopicQuery(query: string): boolean {
  return OFF_TOPIC_REGEX.test(query.trim());
}

function normalizeQueryTokens(rawQuery: string): string[] {
  // Split camelCase (`bigO` -> `big o`, `binarySearch` -> `binary search`) and normalize punctuation
  const spaced = rawQuery
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\bbigo\b/gi, 'big o')
    .replace(/[-_/]+/g, ' ')
    .toLowerCase()
    .trim();

  const rawTokens = spaced.split(/\s+/).filter(Boolean);
  const meaningful = rawTokens.filter(token => !STOP_WORDS.has(token));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

const CONCEPT_ENTRIES: readonly CuratedEntry[] = [
  {
    id: 'concept-complexity',
    label: 'Big-O Time & Space Complexity',
    category: 'Concept',
    keywords: 'big o bigo notation time space complexity amortized recurrence asymptotic',
    prompt: 'What is Big-O notation and how do I analyze time and space complexity?',
  },
  {
    id: 'concept-two-pointers',
    label: 'Two Pointers vs Sliding Window',
    category: 'Concept',
    keywords: 'two pointers sliding window subarray sorted array left right',
    prompt: 'When should I use two pointers vs sliding window?',
  },
  {
    id: 'concept-binary-search',
    label: 'Binary Search loop invariants',
    category: 'Concept',
    keywords: 'binary search mid left right bounds lower upper bound rotated',
    prompt: 'How do binary search loop invariants and boundary conditions work?',
  },
  {
    id: 'concept-bfs-dfs',
    label: 'BFS vs DFS traversal',
    category: 'Concept',
    keywords: 'bfs dfs breadth depth first search graph tree shortest path queue stack',
    prompt: 'When should I pick BFS over DFS for trees and graphs?',
  },
  {
    id: 'concept-dp',
    label: 'Dynamic Programming state & transitions',
    category: 'Concept',
    keywords: 'dynamic programming dp memoization tabulation subproblem recurrence state',
    prompt: 'How do I identify DP state variables and transition equations?',
  },
  {
    id: 'concept-hashmap',
    label: 'Hash Maps & frequency counting',
    category: 'Concept',
    keywords: 'hash map hashmap dictionary set lookup frequency o(1) collision',
    prompt: 'How do hash maps reduce nested loops to linear time?',
  },
  {
    id: 'concept-monotonic-stack',
    label: 'Monotonic Stack pattern',
    category: 'Concept',
    keywords: 'monotonic stack next greater element histogram temperature',
    prompt: 'Explain the monotonic stack pattern and when to use it.',
  },
  {
    id: 'concept-prefix-sum',
    label: 'Prefix Sums & range queries',
    category: 'Concept',
    keywords: 'prefix sum difference array subarray sum equals k range query',
    prompt: 'How do prefix sums with hash maps solve subarray sum problems?',
  },
  {
    id: 'concept-heap',
    label: 'Heaps & Priority Queues (Top K)',
    category: 'Concept',
    keywords: 'heap priority queue min max top k merge k sorted',
    prompt: 'When should I use a min-heap or max-heap for Top-K problems?',
  },
  {
    id: 'concept-backtracking',
    label: 'Backtracking & recursion trees',
    category: 'Concept',
    keywords: 'backtracking recursion subsets permutations combinations pruning',
    prompt: 'How do I structure a backtracking solution with clean pruning?',
  },
  {
    id: 'concept-trie',
    label: 'Tries (Prefix Trees) for strings',
    category: 'Concept',
    keywords: 'trie prefix tree autocomplete word search dictionary',
    prompt: 'How does a Trie work and when is it better than a Hash Set?',
  },
  {
    id: 'concept-union-find',
    label: 'Union-Find (Disjoint Set Union)',
    category: 'Concept',
    keywords: 'union find dsu connected components cycle path compression rank',
    prompt: 'Explain Union-Find with path compression and union by rank.',
  },
  {
    id: 'concept-toposort',
    label: 'Topological Sort & DAGs',
    category: 'Concept',
    keywords: 'topological sort kahn algorithm dag dependency cycle indegree',
    prompt: 'How does Kahn’s topological sort algorithm detect cycles in a DAG?',
  },
  {
    id: 'concept-os-threads',
    label: 'OS Processes, Threads & Deadlocks',
    category: 'Concept',
    keywords: 'os operating system process thread deadlock mutex semaphore concurrency context switch',
    prompt: 'What is the difference between processes, threads, and how do deadlocks happen?',
  },
  {
    id: 'concept-dbms-acid',
    label: 'DBMS Indexing, B-Trees & ACID',
    category: 'Concept',
    keywords: 'dbms sql database index btree b+tree acid transaction isolation normalization',
    prompt: 'How do database indexes (B-Trees) and ACID transactions work?',
  },
  {
    id: 'concept-network',
    label: 'TCP vs UDP, HTTP & DNS',
    category: 'Concept',
    keywords: 'tcp udp http https tls dns networking handshake socket latency',
    prompt: 'How do TCP vs UDP, DNS resolution, and HTTPS/TLS work?',
  },
  {
    id: 'concept-system-design',
    label: 'Caching, Load Balancing & CAP Theorem',
    category: 'Concept',
    keywords: 'system design cache redis load balancer cap theorem sharding consistent hashing',
    prompt: 'How do caching, consistent hashing, and the CAP theorem shape distributed systems?',
  },
  {
    id: 'concept-oop',
    label: 'OOP Principles & SOLID Design',
    category: 'Concept',
    keywords: 'oop object oriented polymorphism encapsulation inheritance solid design patterns',
    prompt: 'Explain OOP principles and SOLID design with practical code examples.',
  },
];

function scoreText(text: string, tokens: string[]): number {
  const lower = text.toLowerCase();
  let matched = 0;
  let score = 0;
  for (const token of tokens) {
    if (lower.startsWith(token)) {
      matched++;
      score += 4;
    } else if (lower.includes(` ${token}`) || lower.includes(`-${token}`)) {
      matched++;
      score += 3;
    } else if (lower.includes(token)) {
      matched++;
      score += 1.5;
    }
  }
  if (matched === 0) return 0;
  // Prefer entries matching all meaningful tokens, while still allowing partial multi-token matches
  return matched === tokens.length ? score + 5 : score * (matched / tokens.length);
}

/**
 * Generates ranked local CS suggestions immediately while AI suggestions load.
 */
export function getAiAutocompleteSuggestions({
  mode = 'concept',
  query,
  problems = [],
  learningPaths = [],
  limit = 5,
}: {
  mode?: 'concept';
  query: string;
  problems?: readonly Pick<Problem, 'id' | 'title' | 'topics'>[];
  learningPaths?: readonly Pick<LearningPath, 'id' | 'title' | 'description'>[];
  limit?: number;
}): AiSuggestion[] {
  const normalized = query.trim();
  if (!normalized || isClearlyOffTopicQuery(normalized)) return [];

  const tokens = normalizeQueryTokens(normalized);
  if (!tokens.length) return [];

  const scored: Array<{ item: AiSuggestion; score: number }> = [];

  const entries = CONCEPT_ENTRIES;
  for (const entry of entries) {
    const labelScore = scoreText(entry.label, tokens) * 2;
    const keywordScore = scoreText(`${entry.label} ${entry.keywords} ${entry.prompt}`, tokens);
    const total = Math.max(labelScore, keywordScore);
    if (total > 0) {
      scored.push({
        item: {
          id: entry.id,
          label: entry.label,
          category: entry.category,
          prompt: entry.prompt,
        },
        score: total + 2,
      });
    }
  }

  if (mode === 'concept') {
    for (const pathItem of learningPaths) {
      const s = scoreText(`${pathItem.title} ${pathItem.description ?? ''}`, tokens);
      if (s > 0) {
        scored.push({
          item: {
            id: `path-${pathItem.id}`,
            label: pathItem.title,
            category: 'Path',
            prompt: `Explain the key patterns and prerequisites in ${pathItem.title}.`,
          },
          score: s + 1,
        });
      }
    }

    for (const problem of problems) {
      const s = scoreText(`${problem.title} ${problem.topics.join(' ')}`, tokens);
      if (s > 0) {
        scored.push({
          item: {
            id: `problem-${problem.id}`,
            label: problem.title,
            category: 'Problem',
            prompt: `Explain the core intuition and optimal pattern behind "${problem.title}" without giving away full code.`,
          },
          score: s,
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label));

  const seen = new Set<string>();
  const results: AiSuggestion[] = [];
  for (const entry of scored) {
    const key = entry.item.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(entry.item);
    if (results.length >= limit) break;
  }
  return results;
}
