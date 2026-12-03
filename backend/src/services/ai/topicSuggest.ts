import { createHash } from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config.js';
import { db } from '../../db/database.js';
import { AppError } from '../../middleware/errorHandler.js';
import { classifyInputDeterministic, maskSecretsAndPii, runOutputGate } from './gates.js';
import { defaultModelRouter, type ModelRouter } from './providers/router.js';
import { getAiRepository, type AiRepository } from './repository.js';
import { loadServerFacts, type ServerFactsInput } from './serverFacts.js';

export const topicSuggestRequestSchema = z.object({
  mode: z.enum(['concept', 'site_help']).default('concept'),
  query: z.string().min(2).max(200),
});

export interface TopicSuggestion {
  id: string;
  label: string;
  category: 'Concept' | 'Problem' | 'Path' | 'Feature';
  prompt: string;
}

export interface TopicSuggestResult {
  onTopic: boolean;
  suggestions: TopicSuggestion[];
  cached: boolean;
}

type SuggestInput = z.output<typeof topicSuggestRequestSchema>
  & Pick<ServerFactsInput, 'user' | 'catalogUserId'>
  & { signal?: AbortSignal };

const OFF_TOPIC_SUGGEST_REGEX =
  /\b(cricket|ipl|football|soccer|nba|nfl|fifa|tennis|match score|live score|batting|bowling|wicket|weather|forecast|temperature|rain today|recipe|cook|biryani|pizza|movie|bollywood|hollywood|celebrity|horoscope|astrology|zodiac|election|president|prime minister|stock price|share price|bitcoin price|forex|betting|casino)\b/i;

const responseSchema = {
  type: 'object',
  properties: {
    onTopic: { type: 'boolean' },
    suggestions: {
      type: 'array',
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          category: { type: 'string', enum: ['Concept', 'Feature'] },
          prompt: { type: 'string' },
        },
        required: ['label', 'category', 'prompt'],
      },
    },
  },
  required: ['onTopic', 'suggestions'],
};

const parsedOutputSchema = z.object({
  onTopic: z.boolean(),
  suggestions: z
    .array(
      z.object({
        label: z.string().min(1).max(80),
        category: z.enum(['Concept', 'Feature']).catch('Concept'),
        prompt: z.string().min(1).max(220),
      }),
    )
    .max(5),
});

const memoryCaches = new WeakMap<AiRepository, Map<string, { value: Omit<TopicSuggestResult, 'cached'>; expiresAt: number }>>();

function getCache(repo: AiRepository) {
  let cache = memoryCaches.get(repo);
  if (!cache) {
    cache = new Map();
    memoryCaches.set(repo, cache);
  }
  return cache;
}

function readMemoryCache(repo: AiRepository, key: string, nowMs: number): Omit<TopicSuggestResult, 'cached'> | undefined {
  const cache = getCache(repo);
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= nowMs) {
    cache.delete(key);
    return undefined;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry.value;
}

function writeMemoryCache(repo: AiRepository, key: string, value: Omit<TopicSuggestResult, 'cached'>, nowMs: number): void {
  const cache = getCache(repo);
  if (cache.has(key)) cache.delete(key);
  cache.set(key, { value, expiresAt: nowMs + 600_000 });
  if (cache.size > 500) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
}

export async function executeTopicSuggestRequest(
  input: SuggestInput,
  deps: {
    repo?: AiRepository;
    router?: Pick<ModelRouter, 'hasAnyConfiguredProvider' | 'generateWithFailover'>;
    now?: () => number;
  } = {},
): Promise<TopicSuggestResult> {
  const now = deps.now ?? Date.now;
  const started = now();

  if (db.hasActiveAiProctorSession(input.catalogUserId, started)) {
    throw new AppError('AI suggestions are disabled during an active proctored session.', 403, 'INTEGRITY_LOCK');
  }

  const normalizedQuery = input.query.trim().replace(/\s+/g, ' ');
  if (normalizedQuery.length < 2) {
    return { onTopic: true, suggestions: [], cached: false };
  }

  const masked = maskSecretsAndPii(normalizedQuery);
  if (masked.maskedText !== normalizedQuery) {
    return { onTopic: true, suggestions: [], cached: false };
  }

  if (OFF_TOPIC_SUGGEST_REGEX.test(normalizedQuery)) {
    return { onTopic: false, suggestions: [], cached: false };
  }

  const repo = deps.repo ?? getAiRepository();
  const router = deps.router ?? defaultModelRouter;
  if (!config.ai.enabled || !router.hasAnyConfiguredProvider()) {
    throw new AppError('AI suggestions are temporarily unavailable.', 503, 'SUGGEST_UNAVAILABLE');
  }

  const [flags, todaySpend, facts] = await Promise.all([
    repo.getRuntimeFlags(),
    repo.getTodaySpendMicroUsd(),
    loadServerFacts({ catalogUserId: input.catalogUserId, user: input.user, mode: input.mode, nowMs: started }),
  ]);

  if (!flags.globalEnabled || flags.disabledModes[input.mode] || todaySpend >= flags.dailySpendCapMicroUsd) {
    throw new AppError('AI suggestions are temporarily unavailable.', 503, 'SUGGEST_UNAVAILABLE');
  }

  const safe = classifyInputDeterministic(normalizedQuery, '', facts);
  if (safe.action !== 'allow') {
    return { onTopic: safe.category !== 'off_topic', suggestions: [], cached: false };
  }

  const hash = createHash('sha256').update(`${input.mode}:${normalizedQuery.toLowerCase()}`).digest('hex');
  const cacheKey = `topic-suggest-v1:${facts.policyVersion}:${input.mode}:${hash}`;

  const memHit = readMemoryCache(repo, cacheKey, started);
  if (memHit) {
    return { ...memHit, cached: true };
  }

  const dbHit = await repo.getExactCache(cacheKey);
  if (dbHit?.response && typeof dbHit.response.onTopic === 'boolean' && Array.isArray(dbHit.response.suggestions)) {
    const cachedVal = {
      onTopic: dbHit.response.onTopic as boolean,
      suggestions: dbHit.response.suggestions as TopicSuggestion[],
    };
    writeMemoryCache(repo, cacheKey, cachedVal, started);
    return { ...cachedVal, cached: true };
  }

  input.signal?.throwIfAborted();

  const systemStaticPrefix =
    input.mode === 'concept'
      ? [
          'You are PrismCode\'s Computer Science autocomplete engine.',
          'Given a partial user query, generate 4 to 5 concise, high-value autocomplete suggestions strictly within Computer Science, programming, algorithms, data structures, Big-O complexity, operating systems, databases, computer networks, distributed systems, compilers, system design, security, and AI/ML engineering.',
          'GUARDRAIL: If the query is clearly NOT about Computer Science or software engineering (for example: cricket/sports scores, weather, movies, celebrities, recipes, politics, or stock prices), you MUST set "onTopic": false and "suggestions": [].',
          'For each suggestion, "label" should be a short scannable title (3-7 words) and "prompt" should be a complete natural question.',
          'Output valid JSON matching the schema only.',
        ].join(' ')
      : [
          'You are PrismCode\'s platform navigation autocomplete engine.',
          'Given a partial user query, generate 3 to 5 concise suggestions about PrismCode features (Problems, Pattern Mastery, Learning Paths, Daily Challenges, Debugging Arena, Code Editor, Mock Interviews, Placement Mocks, Year Planner, Progress Analytics, Settings, AI credits).',
          'GUARDRAIL: If the query is completely unrelated to coding practice or PrismCode (e.g., sports scores, weather, recipes, celebrities), set "onTopic": false and "suggestions": [].',
          'Set "category" to "Feature". Output valid JSON matching the schema only.',
        ].join(' ');

  const { text, ...generation } = await router.generateWithFailover({
    tier: 'small',
    systemStaticPrefix,
    dynamicMessages: [{ role: 'user', content: `Partial query: ${normalizedQuery}` }],
    maxOutputTokens: 260,
    reasoningEffort: 'minimal',
    temperature: 0.2,
    jsonSchema: responseSchema,
    maxModelAttempts: 1,
    signal: input.signal,
  });

  input.signal?.throwIfAborted();

  let resultPayload: Omit<TopicSuggestResult, 'cached'> = { onTopic: true, suggestions: [] };
  try {
    const parsed = parsedOutputSchema.parse(JSON.parse(text));
    const gate = runOutputGate(text, facts);
    if (!gate.ok) {
      resultPayload = { onTopic: true, suggestions: [] };
    } else if (!parsed.onTopic) {
      resultPayload = { onTopic: false, suggestions: [] };
    } else {
      resultPayload = {
        onTopic: true,
        suggestions: parsed.suggestions.map((item, idx) => ({
          id: `ai-${hash.slice(0, 8)}-${idx}`,
          label: maskSecretsAndPii(item.label).maskedText,
          category: input.mode === 'site_help' ? 'Feature' : item.category,
          prompt: maskSecretsAndPii(item.prompt).maskedText,
        })),
      };
    }
  } catch {
    resultPayload = { onTopic: true, suggestions: [] };
  }

  writeMemoryCache(repo, cacheKey, resultPayload, now());
  await Promise.all([
    repo.recordUsage({
      userId: facts.userId,
      feature: input.mode,
      policyVersion: facts.policyVersion,
      verified: null,
      escalated: false,
      ...generation,
      cacheStatus: 'miss',
      ruleIds: [],
      latencyMs: now() - started,
    }),
    repo.setExactCache(cacheKey, resultPayload, facts.policyVersion, 600),
  ]);

  return { ...resultPayload, cached: false };
}
