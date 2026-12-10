export type ProjectLanguage = 'python' | 'javascript' | 'typescript' | 'cpp' | 'java';

export type ProjectTier = 'beginner' | 'intermediate';

export interface ProjectMilestone {
  id: string;
  title: string;
  detail: string;
}

export interface DsaProject {
  id: number;
  slug: string;
  title: string;
  tier: ProjectTier;
  coreFocus: string;
  tags: string[];
  summary: string;
  estimatedMinutes: number;
  milestones: ProjectMilestone[];
  sampleStdin: string;
  starterCode: Record<ProjectLanguage, string>;
}

interface ProjectSeed {
  id: number;
  slug: string;
  title: string;
  tier: ProjectTier;
  coreFocus: string;
  tags: string[];
  summary: string;
  estimatedMinutes: number;
  sampleStdin: string;
  milestones: [string, string][];
}

function buildStarterCode(seed: ProjectSeed): Record<ProjectLanguage, string> {
  const todoLines = seed.milestones
    .map(([title], idx) => `Milestone ${idx + 1}: ${title}`)
    .join(' | ');

  return {
    python: `import sys

# Project #${seed.id}: ${seed.title}
# Core DSA: ${seed.coreFocus}
# ${todoLines}

def solve(raw_input: str) -> str:
    lines = [line.strip() for line in raw_input.splitlines() if line.strip()]
    # TODO: Implement ${seed.title} using ${seed.coreFocus}
    return f"[${seed.title}] Loaded {len(lines)} input line(s): " + " | ".join(lines)

if __name__ == "__main__":
    data = sys.stdin.read()
    print(solve(data))
`,
    javascript: `const fs = require('fs');

// Project #${seed.id}: ${seed.title}
// Core DSA: ${seed.coreFocus}
// ${todoLines}

function solve(rawInput) {
  const lines = rawInput
    .split(/\\r?\\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  // TODO: Implement ${seed.title} using ${seed.coreFocus}
  return \`[${seed.title}] Loaded \${lines.length} input line(s): \${lines.join(' | ')}\`;
}

const input = fs.readFileSync(0, 'utf8');
console.log(solve(input));
`,
    typescript: `import * as fs from 'fs';

// Project #${seed.id}: ${seed.title}
// Core DSA: ${seed.coreFocus}
// ${todoLines}

function solve(rawInput: string): string {
  const lines = rawInput
    .split(/\\r?\\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  // TODO: Implement ${seed.title} using ${seed.coreFocus}
  return \`[${seed.title}] Loaded \${lines.length} input line(s): \${lines.join(' | ')}\`;
}

const input = fs.readFileSync(0, 'utf8');
console.log(solve(input));
`,
    cpp: `#include <iostream>
#include <string>
#include <vector>

// Project #${seed.id}: ${seed.title}
// Core DSA: ${seed.coreFocus}
// ${todoLines}

int main() {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);

    std::vector<std::string> lines;
    std::string line;
    while (std::getline(std::cin, line)) {
        if (!line.empty()) lines.push_back(line);
    }

    // TODO: Implement ${seed.title} using ${seed.coreFocus}
    std::cout << "[${seed.title}] Loaded " << lines.size() << " input line(s)\\n";
    return 0;
}
`,
    java: `import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

// Project #${seed.id}: ${seed.title}
// Core DSA: ${seed.coreFocus}
// ${todoLines}

public class Main {
    public static void main(String[] args) throws Exception {
        BufferedReader reader = new BufferedReader(new InputStreamReader(System.in));
        List<String> lines = new ArrayList<>();
        String line;
        while ((line = reader.readLine()) != null) {
            String trimmed = line.trim();
            if (!trimmed.isEmpty()) lines.add(trimmed);
        }

        // TODO: Implement ${seed.title} using ${seed.coreFocus}
        System.out.println("[${seed.title}] Loaded " + lines.size() + " input line(s)");
    }
}
`,
  };
}

const PROJECT_SEEDS: ProjectSeed[] = [
  {
    id: 1,
    slug: 'snake-game',
    title: 'Snake Game',
    tier: 'beginner',
    coreFocus: 'Arrays, grid collision checks, game loop',
    tags: ['Arrays', 'Queues'],
    summary: 'Grid movement, food spawning, collision detection, and score tracking using a coordinate queue.',
    estimatedMinutes: 45,
    sampleStdin: '5 5\nR R D L',
    milestones: [
      ['Represent grid & snake deque', 'Model the board dimensions and ordered snake body cells.'],
      ['Process directional moves', 'Advance the head cell and pop/grow tail on food pickup.'],
      ['Detect wall & self collisions', 'Halt the simulation cleanly and report final score.'],
    ],
  },
  {
    id: 2,
    slug: 'sorting-visualizer',
    title: 'Sorting Visualizer',
    tier: 'beginner',
    coreFocus: 'Sorting algorithms, step-by-step swaps',
    tags: ['Sorting & Search', 'Arrays'],
    summary: 'Emit step-by-step comparison and swap frames across Bubble, Merge, and Quick Sort.',
    estimatedMinutes: 40,
    sampleStdin: 'quicksort\n5 2 9 1 5 6',
    milestones: [
      ['Emit comparison & swap frames', 'Log each pivot/swap operation as structured trace events.'],
      ['Implement 2+ sorting engines', 'Support Quick Sort and Merge Sort behind a common runner.'],
      ['Count swaps & comparisons', 'Output sorted array alongside operation telemetry.'],
    ],
  },
  {
    id: 3,
    slug: 'maze-solver',
    title: 'Maze Solver',
    tier: 'beginner',
    coreFocus: 'BFS, DFS, stacks, queues, backtracking',
    tags: ['Graphs', 'Queues', 'Backtracking'],
    summary: 'Shortest-path discovery and dead-end detection on a 2D grid using BFS and DFS.',
    estimatedMinutes: 50,
    sampleStdin: '4 4\nS . # .\n. . # .\n# . . .\n# # . E',
    milestones: [
      ['Parse grid walls & endpoints', 'Locate start (S), exit (E), and blocked (#) cells.'],
      ['Compute shortest path via BFS', 'Track parent pointers to reconstruct the shortest coordinate path.'],
      ['Handle unreachable mazes', 'Detect blocked paths and return a clear status message.'],
    ],
  },
  {
    id: 4,
    slug: 'linked-list-implementation',
    title: 'Linked List Implementation',
    tier: 'beginner',
    coreFocus: 'Singly & doubly linked lists, reversal',
    tags: ['Linked Lists'],
    summary: 'Singly and doubly linked lists supporting insertion, deletion, search, traversal, and in-place reversal.',
    estimatedMinutes: 35,
    sampleStdin: 'PUSH_BACK 10\nPUSH_BACK 20\nPUSH_FRONT 5\nREVERSE\nPRINT',
    milestones: [
      ['Build Node & pointer links', 'Implement head/tail references for O(1) front/back insertion.'],
      ['Support delete & search', 'Remove nodes by value while preserving next/prev invariants.'],
      ['Implement in-place reversal', 'Reverse links iteratively in O(n) time and O(1) space.'],
    ],
  },
  {
    id: 5,
    slug: 'binary-tree-construction',
    title: 'Binary Tree Construction',
    tier: 'beginner',
    coreFocus: 'Recursive tree traversals, height/leaf checks',
    tags: ['Trees'],
    summary: 'Build a binary tree from level-order input and compute height, leaf count, and DFS/BFS traversals.',
    estimatedMinutes: 40,
    sampleStdin: '1 2 3 4 5 null 7',
    milestones: [
      ['Deserialize level-order input', 'Construct tree nodes from array representation with nulls.'],
      ['Implement pre/in/post traversals', 'Return all three recursive DFS orderings cleanly.'],
      ['Compute height & leaf metrics', 'Report tree depth and total leaf node count.'],
    ],
  },
  {
    id: 6,
    slug: 'graph-algorithms-implementation',
    title: 'Graph Algorithms Implementation',
    tier: 'beginner',
    coreFocus: 'Dijkstra, DFS, cycle detection, priority queues',
    tags: ['Graphs', 'Trie & Heap'],
    summary: 'Adjacency-list graph toolkit with DFS traversal, cycle detection, and Dijkstra shortest paths.',
    estimatedMinutes: 55,
    sampleStdin: '4 4\n0 1 4\n0 2 1\n2 1 2\n1 3 1',
    milestones: [
      ['Build weighted adjacency list', 'Store directed/undirected edges with weights.'],
      ['Implement DFS & cycle check', 'Detect back-edges using recursion stack / state colors.'],
      ['Run Dijkstra with min-heap', 'Compute shortest distances from source node 0.'],
    ],
  },
  {
    id: 7,
    slug: 'sudoku-solver',
    title: 'Sudoku Solver',
    tier: 'beginner',
    coreFocus: 'Constraint checking, recursive backtracking',
    tags: ['Backtracking', 'Arrays'],
    summary: 'Constraint validation and recursive backtracking engine for solving 9x9 Sudoku boards.',
    estimatedMinutes: 50,
    sampleStdin: '53..7....\n6..195...\n.98....6.\n8...6...3\n4..8.3..1\n7...2...6\n.6....28.\n...419..5\n....8..79',
    milestones: [
      ['Track row/col/box bitmasks or sets', 'Validate candidate digits 1–9 in O(1) time.'],
      ['Write recursive backtracking', 'Choose empty cells and backtrack on dead ends.'],
      ['Format solved 9x9 board', 'Verify and print the completed Sudoku grid.'],
    ],
  },
  {
    id: 8,
    slug: 'travel-planner-graphs',
    title: 'Travel Planner using Graphs',
    tier: 'beginner',
    coreFocus: 'Weighted graphs, shortest path, priority queues',
    tags: ['Graphs', 'Trie & Heap'],
    summary: 'Find minimum-cost or shortest-distance routes between cities using weighted graphs and Dijkstra.',
    estimatedMinutes: 45,
    sampleStdin: 'Delhi Jaipur 280\nJaipur Udaipur 390\nDelhi Agra 230\nAgra Jaipur 240\nQUERY Delhi Udaipur',
    milestones: [
      ['Map city names to graph nodes', 'Build a weighted undirected city network.'],
      ['Find optimal path with Dijkstra', 'Track predecessor city names to reconstruct the route.'],
      ['Output route & total distance', 'Print the ordered itinerary and cumulative distance.'],
    ],
  },
  {
    id: 9,
    slug: 'file-zipper-huffman',
    title: 'File Zipper Project',
    tier: 'beginner',
    coreFocus: 'Huffman coding, binary trees, bit operations',
    tags: ['Trees', 'Trie & Heap', 'Greedy & DP'],
    summary: 'Lossless text compression and decompression using Huffman frequency trees and variable-length bit codes.',
    estimatedMinutes: 60,
    sampleStdin: 'abracadabra',
    milestones: [
      ['Build character frequency map', 'Count character occurrences and push leaves into a min-heap.'],
      ['Construct Huffman binary tree', 'Merge two lowest-frequency nodes until one root remains.'],
      ['Encode & decode round-trip', 'Output bitstring, compression ratio, and verified decoded text.'],
    ],
  },
  {
    id: 10,
    slug: 'dynamic-event-scheduling',
    title: 'Dynamic Event Scheduling Using Graph',
    tier: 'beginner',
    coreFocus: 'Graph coloring, greedy slot allocation',
    tags: ['Graphs', 'Greedy & DP'],
    summary: 'Assign non-conflicting rooms or time slots to overlapping events using greedy graph coloring.',
    estimatedMinutes: 45,
    sampleStdin: 'E1 09:00 10:30\nE2 10:00 11:30\nE3 11:00 12:00\nE4 12:30 13:30',
    milestones: [
      ['Build conflict graph edges', 'Connect two events whenever their time intervals overlap.'],
      ['Apply greedy graph coloring', 'Assign the lowest available slot color to each event.'],
      ['Report minimum slots & schedule', 'Output total rooms/slots needed and event assignments.'],
    ],
  },
  {
    id: 11,
    slug: 'social-media-trend-analyzer',
    title: 'Social Media Trend Analyzer Using Trie and Heap',
    tier: 'beginner',
    coreFocus: 'Trie prefix lookup, heap ranking',
    tags: ['Trie & Heap', 'Hash Maps'],
    summary: 'Ingest hashtag streams for O(L) prefix autocomplete via a Trie and Top-K ranking via a min-heap.',
    estimatedMinutes: 55,
    sampleStdin: '#dsa #dp #dijkstra #dsa #dfs #dp #dsa\nTOP 2\nPREFIX #d',
    milestones: [
      ['Insert hashtags into Trie & frequency map', 'Track exact counts for every ingested tag.'],
      ['Return Top-K trends using a heap', 'Maintain an O(N log K) min-heap for top hashtags.'],
      ['Query prefix suggestions from Trie', 'Return ranked completions matching a prefix.'],
    ],
  },
  {
    id: 12,
    slug: 'to-do-list-manager',
    title: 'Creating a To-Do List',
    tier: 'beginner',
    coreFocus: 'Task insertion, editing, organization',
    tags: ['Arrays', 'Hash Maps'],
    summary: 'Command-driven task manager supporting add, edit, complete, filter, and ordered listing.',
    estimatedMinutes: 30,
    sampleStdin: 'ADD Write tests\nADD Review PR\nDONE 1\nLIST',
    milestones: [
      ['Store tasks with unique IDs', 'Support O(1) lookup by task ID for edits and completion.'],
      ['Implement ADD, EDIT, DONE, DELETE', 'Process sequential CLI commands cleanly.'],
      ['Print formatted task summary', 'Show pending vs. completed task counts.'],
    ],
  },
  {
    id: 13,
    slug: 'phonebook-hashmap',
    title: 'Building a Phonebook',
    tier: 'beginner',
    coreFocus: 'Hash maps for fast contact lookup/delete',
    tags: ['Hash Maps'],
    summary: 'Contact directory backed by hash maps for O(1) average lookup, update, prefix filter, and deletion.',
    estimatedMinutes: 30,
    sampleStdin: 'ADD Ada 9876543210\nADD Grace 9123456780\nFIND Ada\nDEL Grace\nFIND Grace',
    milestones: [
      ['Store contacts in hash map', 'Normalize names and map to phone numbers.'],
      ['Support lookup, update & delete', 'Handle missing contacts without errors.'],
      ['Support prefix contact search', 'List matching contacts sorted alphabetically.'],
    ],
  },
  {
    id: 14,
    slug: 'simple-calculator-stack',
    title: 'Build a Simple Calculator',
    tier: 'beginner',
    coreFocus: 'Stack-based expression evaluation',
    tags: ['Stacks & Queues'],
    summary: 'Evaluate infix arithmetic expressions with parentheses and operator precedence using two stacks.',
    estimatedMinutes: 40,
    sampleStdin: '(12 + 8) * 3 - 10 / 2',
    milestones: [
      ['Tokenize numbers, operators & parens', 'Handle multi-digit integers and whitespace cleanly.'],
      ['Respect precedence via operator stack', 'Evaluate *, / before +, - and resolve parentheses.'],
      ['Guard against division by zero', 'Return clear error output for malformed expressions.'],
    ],
  },
  {
    id: 15,
    slug: 'students-grade-checker',
    title: "Students' Grade Checker",
    tier: 'beginner',
    coreFocus: 'Record storage, sorting & grade evaluation',
    tags: ['Hash Maps', 'Sorting & Search'],
    summary: 'Store student scores, compute letter grades and class percentiles, and rank top performers.',
    estimatedMinutes: 30,
    sampleStdin: 'Alice 92\nBob 78\nCharlie 85\nTOP 2',
    milestones: [
      ['Parse student records', 'Store scores per student and validate 0–100 bounds.'],
      ['Assign letter grades & averages', 'Compute GPA/grade tiers and class mean/median.'],
      ['Rank Top-K students', 'Sort students by score descending with tie-breaking.'],
    ],
  },
  {
    id: 16,
    slug: 'plagiarism-detection-system',
    title: 'Plagiarism Detection System',
    tier: 'beginner',
    coreFocus: 'Rolling hash / k-gram text comparison',
    tags: ['Hash Maps', 'Sorting & Search'],
    summary: 'Compare two documents using normalized k-gram shingle sets and Jaccard similarity scoring.',
    estimatedMinutes: 45,
    sampleStdin: 'DOC1: data structures and algorithms power fast software\nDOC2: fast software relies on data structures and algorithms',
    milestones: [
      ['Normalize & tokenize documents', 'Lowercase, strip punctuation, and split into word tokens.'],
      ['Generate k-gram shingles', 'Build overlapping word n-grams stored in hash sets.'],
      ['Compute Jaccard similarity %', 'Report overlapping phrases and percentage match.'],
    ],
  },
  {
    id: 17,
    slug: 'crossword-puzzle-game',
    title: 'Crossword Puzzle Game',
    tier: 'beginner',
    coreFocus: 'Grid placement & backtracking solver',
    tags: ['Backtracking', 'Arrays'],
    summary: 'Place a word list onto a crossword grid by matching intersections across horizontal and vertical slots.',
    estimatedMinutes: 55,
    sampleStdin: '5 5\n+ - + + +\n+ - + + +\n- - - - -\n+ - + + +\n+ + + + +\nWORDS: CATS,ART',
    milestones: [
      ['Identify horizontal & vertical slots', 'Scan contiguous fillable cells of length >= 2.'],
      ['Check letter intersection constraints', 'Ensure overlapping cells match existing characters.'],
      ['Backtrack to fill all words', 'Place all words and print the solved crossword grid.'],
    ],
  },
  {
    id: 18,
    slug: 'task-scheduler-heap',
    title: 'Task Scheduler',
    tier: 'beginner',
    coreFocus: 'Priority-based execution scheduling',
    tags: ['Trie & Heap', 'Queues'],
    summary: 'Schedule tasks by priority and cooldown constraints using a max-heap and waiting queue.',
    estimatedMinutes: 45,
    sampleStdin: 'TASK Deploy 10\nTASK Backup 3\nTASK Hotfix 20\nRUN_ALL',
    milestones: [
      ['Model task priority queue', 'Push tasks with priority and insertion sequence.'],
      ['Break priority ties FIFO', 'Execute higher-priority tasks first cleanly.'],
      ['Log execution timeline', 'Output the exact scheduled order and idle slots if any.'],
    ],
  },
  {
    id: 19,
    slug: 'pathfinding-visualizer',
    title: 'Pathfinding Algorithms Visualizer',
    tier: 'beginner',
    coreFocus: 'Interactive grid search visualization',
    tags: ['Graphs', 'Queues', 'Trie & Heap'],
    summary: 'Compare BFS and A* / Dijkstra exploration order and visited node counts on weighted grids.',
    estimatedMinutes: 50,
    sampleStdin: 'BFS\n3 4\nS . . .\n. # # .\n. . . E',
    milestones: [
      ['Emit visited-cell trace', 'Record each explored coordinate in visit order.'],
      ['Implement BFS & A* heuristic', 'Compare Manhattan-guided A* against unweighted BFS.'],
      ['Output path length & nodes explored', 'Summarize efficiency between algorithms.'],
    ],
  },
  {
    id: 20,
    slug: 'library-management-system',
    title: 'Library Management System',
    tier: 'intermediate',
    coreFocus: 'Catalog, borrowing & search workflows',
    tags: ['Hash Maps', 'Trie & Heap'],
    summary: 'Manage book inventory, ISBN lookup, member borrow/return queues, and overdue tracking.',
    estimatedMinutes: 55,
    sampleStdin: 'ADD_BOOK 101 CLRS 2\nBORROW 101 UserA\nBORROW 101 UserB\nBORROW 101 UserC\nRETURN 101 UserA',
    milestones: [
      ['Index books by ISBN & title', 'Support O(1) availability checks and copy counts.'],
      ['Maintain waitlist FIFO queue', 'Queue borrowers when all copies are checked out.'],
      ['Auto-assign on return', 'Notify/assign the next waitlisted member on return.'],
    ],
  },
  {
    id: 21,
    slug: 'banking-management-system',
    title: 'Banking Management System',
    tier: 'intermediate',
    coreFocus: 'Account workflows, deposits & ledger',
    tags: ['Hash Maps', 'Arrays'],
    summary: 'Transactional account ledger supporting create, deposit, withdraw, atomic transfer, and audit history.',
    estimatedMinutes: 50,
    sampleStdin: 'CREATE A1 1000\nCREATE A2 500\nTRANSFER A1 A2 300\nBALANCE A1\nBALANCE A2',
    milestones: [
      ['Store accounts & balances', 'Validate positive amounts and prevent overdrafts.'],
      ['Implement atomic transfers', 'Debit source and credit destination consistently.'],
      ['Record immutable ledger log', 'Support mini-statement queries per account.'],
    ],
  },
  {
    id: 22,
    slug: 'social-network-analysis',
    title: 'Social Network Analysis',
    tier: 'intermediate',
    coreFocus: 'Graph modeling of users & connections',
    tags: ['Graphs', 'Queues'],
    summary: 'Analyze mutual friends, shortest degree of separation, and friend-of-friend suggestions on a social graph.',
    estimatedMinutes: 55,
    sampleStdin: 'EDGE Ada Grace\nEDGE Grace Alan\nEDGE Alan Tim\nDEGREES Ada Tim\nSUGGEST Ada',
    milestones: [
      ['Build undirected user graph', 'Store adjacency sets for fast mutual-friend intersections.'],
      ['Compute degree of separation', 'Use BFS to find shortest connection path between two users.'],
      ['Rank friend recommendations', 'Sort non-friend 2-hop neighbors by mutual friend count.'],
    ],
  },
  {
    id: 23,
    slug: 'cash-flow-minimizer',
    title: 'Cash Flow Minimizer',
    tier: 'intermediate',
    coreFocus: 'Graph/greedy debt settlement minimization',
    tags: ['Graphs', 'Greedy & DP', 'Trie & Heap'],
    summary: 'Minimize the total number of cash transactions required to settle group debts using net-balance heaps.',
    estimatedMinutes: 55,
    sampleStdin: 'Alice Bob 50\nBob Charlie 30\nCharlie Alice 20',
    milestones: [
      ['Compute net balance per person', 'Aggregate inflows minus outflows into a net balance map.'],
      ['Pair max creditor with max debtor', 'Use two heaps (or greedy min/max) to settle balances.'],
      ['Print minimal settlement transfers', 'Output the reduced list of exact payments.'],
    ],
  },
  {
    id: 24,
    slug: 'ecommerce-inventory-system',
    title: 'E-commerce Inventory Management System',
    tier: 'intermediate',
    coreFocus: 'Fast catalog & stock lookup structures',
    tags: ['Hash Maps', 'Trie & Heap'],
    summary: 'Manage SKUs, stock reservations, low-stock threshold alerts, and category price range queries.',
    estimatedMinutes: 55,
    sampleStdin: 'ADD SKU1 Keyboard 49.99 5\nORDER SKU1 4\nLOW_STOCK 3',
    milestones: [
      ['Index SKUs in hash map', 'Support O(1) price and stock updates.'],
      ['Validate order reservations', 'Reject orders exceeding available inventory atomically.'],
      ['Surface low-stock alerts', 'Query SKUs below threshold using a min-heap or sorted index.'],
    ],
  },
  {
    id: 25,
    slug: 'polynomial-addition-linked-list',
    title: 'Polynomial Addition using Linked Lists',
    tier: 'intermediate',
    coreFocus: 'Linked-list storage of terms & summing',
    tags: ['Linked Lists'],
    summary: 'Represent sparse polynomials as exponent-sorted linked lists and compute their exact sum.',
    estimatedMinutes: 40,
    sampleStdin: '3x^4 + 2x^2 + 5\n4x^3 + 3x^2 - 5',
    milestones: [
      ['Parse terms into sorted nodes', 'Store `(coeff, power)` pairs in descending exponent order.'],
      ['Merge two polynomial lists', 'Combine like powers in O(m + n) two-pointer pass.'],
      ['Format clean equation output', 'Omit zero-coefficient terms and format signs cleanly.'],
    ],
  },
  {
    id: 26,
    slug: 'undo-redo-stacks',
    title: 'Undo/Redo Logic Implementation',
    tier: 'intermediate',
    coreFocus: 'Stack-driven text editor state history',
    tags: ['Stacks & Queues'],
    summary: 'Text buffer supporting insert, delete, undo, and redo operations with two history stacks.',
    estimatedMinutes: 40,
    sampleStdin: 'APPEND Hello\nAPPEND World\nUNDO\nREDO\nPRINT',
    milestones: [
      ['Maintain undo & redo stacks', 'Push inverse or snapshot operations on every edit.'],
      ['Clear redo stack on new edit', 'Preserve linear history invariant after branching edits.'],
      ['Handle empty stack guards', 'Ignore no-op UNDO/REDO calls gracefully.'],
    ],
  },
  {
    id: 27,
    slug: 'bank-token-number-system',
    title: 'Bank Token Number System',
    tier: 'intermediate',
    coreFocus: 'Queue-based waiting room token simulation',
    tags: ['Queues', 'Trie & Heap'],
    summary: 'Simulate a multi-counter service queue with sequential token issuance, priority tokens, and counter closing.',
    estimatedMinutes: 45,
    sampleStdin: 'ISSUE Regular\nISSUE Priority\nISSUE Regular\nSERVE Counter1\nSERVE Counter2\nSTATUS',
    milestones: [
      ['Issue sequential tokens', 'Separate priority queue from standard FIFO waiting queue.'],
      ['Serve next customer per counter', 'Always dispatch priority tokens before regular tokens.'],
      ['Report queue & counter stats', 'Print pending counts and served history on STATUS.'],
    ],
  },
  {
    id: 28,
    slug: 'music-playlist-manager',
    title: 'Music Playlist Manager',
    tier: 'intermediate',
    coreFocus: 'Doubly linked-list next/previous/loop backend',
    tags: ['Linked Lists'],
    summary: 'Doubly linked list music player supporting add, remove, next, previous, shuffle, and repeat-loop modes.',
    estimatedMinutes: 45,
    sampleStdin: 'ADD TrackA\nADD TrackB\nADD TrackC\nNEXT\nPREV\nCURRENT',
    milestones: [
      ['Build circular/doubly linked list', 'Maintain a current-track pointer with O(1) next/prev.'],
      ['Support loop & remove operations', 'Update adjacent pointers cleanly when deleting the active track.'],
      ['Display playback state', 'Print current track and full queue order.'],
    ],
  },
  {
    id: 29,
    slug: 'url-shortener-service',
    title: 'URL Shortener Service',
    tier: 'intermediate',
    coreFocus: 'Base62 hashing & bidirectional mapping',
    tags: ['Hash Maps'],
    summary: 'Generate collision-free Base62 short codes, resolve redirects in O(1), and track click analytics.',
    estimatedMinutes: 45,
    sampleStdin: 'SHORTEN https://prismcode.dev/problems/two-sum\nRESOLVE 1\nSTATS 1',
    milestones: [
      ['Implement Base62 encoder/decoder', 'Convert auto-incrementing IDs or hashes to compact short codes.'],
      ['Deduplicate identical URLs', 'Return existing short code if the long URL was already shortened.'],
      ['Track redirect hit counts', 'Record access counts per short link cleanly.'],
    ],
  },
  {
    id: 30,
    slug: 'autocomplete-engine-trie',
    title: 'Autocomplete Engine',
    tier: 'intermediate',
    coreFocus: 'Prefix search & cached ranking optimization',
    tags: ['Trees', 'Trie & Heap'],
    summary: 'Low-latency Trie autocomplete engine with frequency-weighted Top-3 suggestions per prefix.',
    estimatedMinutes: 55,
    sampleStdin: 'INSERT apple 10\nINSERT app 25\nINSERT application 5\nINSERT banana 30\nSUGGEST app',
    milestones: [
      ['Build Trie with terminal weights', 'Store word frequencies at end-of-word nodes.'],
      ['Collect & rank Top-K matches', 'Traverse subtrie (or cache top-3 at nodes) by frequency.'],
      ['Break ties lexicographically', 'Ensure deterministic ordering for equal frequencies.'],
    ],
  },
  {
    id: 31,
    slug: 'movie-recommendation-system',
    title: 'Movie Recommendation System',
    tier: 'intermediate',
    coreFocus: 'Bipartite graph & similarity scoring',
    tags: ['Graphs', 'Hash Maps'],
    summary: 'Recommend unwatched movies using user-movie bipartite graphs and cosine/Jaccard neighbor similarity.',
    estimatedMinutes: 55,
    sampleStdin: 'WATCH U1 Inception Interstellar\nWATCH U2 Inception Interstellar Tenet\nRECOMMEND U1',
    milestones: [
      ['Model user-movie bipartite graph', 'Map users to watched sets and movies to watcher sets.'],
      ['Score similar users', 'Compute Jaccard overlap between target user and neighbors.'],
      ['Rank unseen recommendations', 'Output top candidate movies sorted by weighted score.'],
    ],
  },
  {
    id: 32,
    slug: 'graph-based-sudoku-solver',
    title: 'Graph-Based Sudoku Solver',
    tier: 'intermediate',
    coreFocus: '81-node constraint graph coloring',
    tags: ['Graphs', 'Backtracking'],
    summary: 'Model Sudoku as an 81-vertex graph coloring problem with MRV (Minimum Remaining Values) heuristic.',
    estimatedMinutes: 60,
    sampleStdin: '53..7....\n6..195...\n.98....6.\n8...6...3\n4..8.3..1\n7...2...6\n.6....28.\n...419..5\n....8..79',
    milestones: [
      ['Build 81-node adjacency graph', 'Link each cell to its 20 peer cells (row, col, 3x3 box).'],
      ['Pick cell via MRV heuristic', 'Select the unassigned vertex with the fewest valid colors.'],
      ['Solve via backtracking + pruning', 'Color all 81 vertices and print the solved board.'],
    ],
  },
  {
    id: 33,
    slug: 'stock-price-prediction',
    title: 'Stock Price Prediction',
    tier: 'intermediate',
    coreFocus: 'Sliding windows, monotonic stack & DP profit',
    tags: ['Greedy & DP', 'Stacks & Queues', 'Arrays'],
    summary: 'Compute moving averages, next-greater-price spans (monotonic stack), and max K-transaction DP profit.',
    estimatedMinutes: 50,
    sampleStdin: 'PRICES 100 80 60 70 60 75 85\nWINDOW 3\nMAX_TRANSACTIONS 2',
    milestones: [
      ['Compute sliding-window SMA', 'Maintain running window sum in O(1) per day.'],
      ['Compute stock span with stack', 'Use a monotonic stack to find consecutive <= days.'],
      ['Maximize profit with DP', 'Calculate optimal buy/sell profit with at most K transactions.'],
    ],
  },
];

export const DSA_PROJECTS: DsaProject[] = PROJECT_SEEDS.map((seed) => ({
  id: seed.id,
  slug: seed.slug,
  title: seed.title,
  tier: seed.tier,
  coreFocus: seed.coreFocus,
  tags: seed.tags,
  summary: seed.summary,
  estimatedMinutes: seed.estimatedMinutes,
  sampleStdin: seed.sampleStdin,
  milestones: seed.milestones.map(([title, detail], idx) => ({
    id: `${seed.slug}-m${idx + 1}`,
    title,
    detail,
  })),
  starterCode: buildStarterCode(seed),
}));

export function getDsaProjectBySlug(slug?: string): DsaProject | undefined {
  return slug ? DSA_PROJECTS.find((p) => p.slug === slug) : undefined;
}
