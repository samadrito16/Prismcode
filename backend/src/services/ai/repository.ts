import crypto from 'node:crypto';
import { readStore, writeStore } from '../../db/jsonStoreFile.js';
import { reportStorageFailure } from '../../observability.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { PrismaClient } from '@prisma/client';
import { config } from '../../config.js';
import { contentDatabase } from '../../db/prisma.js';
import type {
  AiCacheEntry,
  AiFeedbackRecord,
  AiLocale,
  AiMode,
  AiPolicyVersionRecord,
  AiQuotaRecord,
  AiReport,
  AiRuntimeFlags,
  AiTelemetrySummary,
  AiUsageRecord,
  CacheStatus,
  ConceptCacheEntry,
  CreditReservationResult,
  ProblemHintRecord,
} from './types.js';

export interface AiRepository {
  init(): Promise<void>;
  upsertPolicyVersion(version: string, contentSha256: string): Promise<AiPolicyVersionRecord>;
  getQuota(userId: string, periodStart: string, defaultLimit: number): Promise<AiQuotaRecord>;
  reserveCreditsAtomic(
    userId: string,
    periodStart: string,
    creditsLimit: number,
    cost: number,
  ): Promise<CreditReservationResult>;
  reserveAutocompleteQuotaAtomic(userId: string, utcDay: string, dailyLimit: number): Promise<CreditReservationResult>;
  refundCredits(userId: string, periodStart: string, cost: number): Promise<void>;
  getExactCache(key: string): Promise<AiCacheEntry | null>;
  setExactCache(
    key: string,
    response: Record<string, unknown>,
    policyVersion: string,
    ttlSeconds: number,
  ): Promise<void>;
  getPregeneratedHint(problemId: string, level: 0 | 1 | 2 | 3, locale: AiLocale): Promise<ProblemHintRecord | null>;
  upsertPregeneratedHint(record: Omit<ProblemHintRecord, 'updatedAt'>): Promise<ProblemHintRecord>;
  insertPregeneratedDraft(record: Omit<ProblemHintRecord, 'updatedAt' | 'reviewedBy'>): Promise<boolean>;
  approvePregeneratedHint(problemId: string, level: 0 | 1 | 2 | 3, locale: AiLocale, body: string, reviewer: string): Promise<boolean>;
  listPregeneratedHints(problemId: string, locale: AiLocale): Promise<ProblemHintRecord[]>;
  listHintReviewQueue(): Promise<Array<{ problemId: string; pending: number }>>;
  searchSemanticConceptCache(
    embedding: number[],
    locale: AiLocale,
    policyVersion: string,
    minSimilarity: number,
  ): Promise<ConceptCacheEntry | null>;
  insertSemanticConceptCache(entry: Omit<ConceptCacheEntry, 'id' | 'similarity'>): Promise<void>;
  recordUsage(record: Omit<AiUsageRecord, 'id' | 'createdAt'>): Promise<AiUsageRecord>;
  usageBelongsTo(id: string, userId: string, feature: string): Promise<boolean>;
  getTodaySpendMicroUsd(): Promise<number>;
  getTelemetrySummary(): Promise<AiTelemetrySummary>;
  listUsageCosts(): Promise<Array<{ userId: string; requests: number; costMicroUsd: number }>>;
  listRecentUsage(): Promise<AiUsageRecord[]>;
  getRuntimeFlags(): Promise<AiRuntimeFlags>;
  setRuntimeFlags(patch: Partial<AiRuntimeFlags>, updatedBy: string): Promise<AiRuntimeFlags>;
  createFeedback(entry: Omit<AiFeedbackRecord, 'id' | 'createdAt' | 'status'>): Promise<AiFeedbackRecord>;
  listFeedback(status?: AiFeedbackRecord['status']): Promise<AiFeedbackRecord[]>;
  listReports(status: AiFeedbackRecord['status'], offset: number, limit: number, id?: string): Promise<AiReport[]>;
  updateReport(id: string, from: AiFeedbackRecord['status'], to: AiFeedbackRecord['status']): Promise<boolean>;
}

const DEFAULT_RUNTIME_FLAGS = (): AiRuntimeFlags => ({
  globalEnabled: config.ai.enabled,
  disabledModes: {},
  dailySpendCapMicroUsd: config.ai.dailySpendCapMicroUsd,
  canaryPercent: 100,
});

function reportWithUsage(report: AiFeedbackRecord, usage?: AiReport['usage']): AiReport {
  const { userId, rating, ...metadata } = report;
  return { ...metadata, rating: rating as AiReport['rating'], usage };
}

function usageMetadata(usage?: AiUsageRecord): AiReport['usage'] {
  if (!usage) return undefined;
  const { sessionId, provider, model, cacheStatus, ruleIds, policyVersion, createdAt } = usage;
  return { sessionId, provider, model, cacheStatus, ruleIds, policyVersion, createdAt };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function currentBillingPeriodStart(now = new Date()): string {
  return `${now.toISOString().slice(0, 7)}-01`;
}

interface JsonAiStoreSchema {
  policyVersions: Record<string, AiPolicyVersionRecord>;
  quotas: Record<string, AiQuotaRecord>;
  caches: Record<string, AiCacheEntry>;
  problemHints: Record<string, ProblemHintRecord>;
  conceptCache: ConceptCacheEntry[];
  usages: AiUsageRecord[];
  feedback: AiFeedbackRecord[];
  runtimeFlags: AiRuntimeFlags;
}

/**
 * Zero-dependency local JSON repository used when DATABASE_URL is not configured.
 * Serializes mutations through an in-process promise queue so credit reservations are atomic.
 */
export class JsonAiRepository implements AiRepository {
  private store: JsonAiStoreSchema = {
    policyVersions: {},
    quotas: {},
    caches: {},
    problemHints: {},
    conceptCache: [],
    usages: [],
    feedback: [],
    runtimeFlags: DEFAULT_RUNTIME_FLAGS(),
  };

  private initialized = false;
  private storageFailed = false;
  private lockQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly filePath: string = config.ai.storePath) {}

  private withLock<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = this.lockQueue.then(() => {
      if (this.storageFailed) throw new AppError('AI storage is temporarily unavailable.', 503, 'AI_STORAGE_UNAVAILABLE');
      return fn();
    });
    this.lockQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    await this.withLock(async () => {
      if (this.initialized) return;
      try {
        const parsed = await readStore<JsonAiStoreSchema>(this.filePath,
          ['conceptCache', 'usages', 'feedback'], ['policyVersions', 'quotas', 'caches', 'problemHints', 'runtimeFlags']);
        if (parsed) {
          this.store = {
            policyVersions: parsed.policyVersions || {},
            quotas: parsed.quotas || {},
            caches: parsed.caches || {},
            problemHints: parsed.problemHints || {},
            conceptCache: parsed.conceptCache || [],
            usages: parsed.usages || [],
            feedback: parsed.feedback || [],
            runtimeFlags: parsed.runtimeFlags || DEFAULT_RUNTIME_FLAGS(),
          };
        }
      } catch {
        this.storageFailed = true;
        reportStorageFailure('ai', 'read');
        throw new AppError('AI storage is temporarily unavailable.', 503, 'AI_STORAGE_UNAVAILABLE');
      }
      await this.persist();
      this.initialized = true;
    });
  }

  private async persist(): Promise<void> {
    try {
      await writeStore(this.filePath, this.store);
    } catch {
      this.storageFailed = true;
      reportStorageFailure('ai', 'write');
      throw new AppError('AI storage is temporarily unavailable.', 503, 'AI_STORAGE_UNAVAILABLE');
    }
  }

  public async upsertPolicyVersion(version: string, contentSha256: string): Promise<AiPolicyVersionRecord> {
    await this.init();
    return this.withLock(async () => {
      const existing = this.store.policyVersions[version];
      if (existing && existing.contentSha256 === contentSha256) return existing;
      const record: AiPolicyVersionRecord = {
        version,
        contentSha256,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      this.store.policyVersions[version] = record;
      await this.persist();
      return record;
    });
  }

  public async getQuota(userId: string, periodStart: string, defaultLimit: number): Promise<AiQuotaRecord> {
    await this.init();
    return this.withLock(async () => {
      const key = `${userId}:${periodStart}`;
      const existing = this.store.quotas[key];
      if (existing) {
        if (existing.creditsLimit !== defaultLimit) {
          existing.creditsLimit = defaultLimit;
          await this.persist();
        }
        return { ...existing };
      }
      const created: AiQuotaRecord = { userId, periodStart, creditsLimit: defaultLimit, creditsUsed: 0 };
      this.store.quotas[key] = created;
      await this.persist();
      return { ...created };
    });
  }

  public reserveAutocompleteQuotaAtomic(userId: string, utcDay: string, dailyLimit: number) {
    return this.reserveCreditsAtomic(`autocomplete:${userId}`, `day:${utcDay}`, dailyLimit, 1);
  }

  public async reserveCreditsAtomic(
    userId: string,
    periodStart: string,
    creditsLimit: number,
    cost: number,
  ): Promise<CreditReservationResult> {
    await this.init();
    return this.withLock(async () => {
      const key = `${userId}:${periodStart}`;
      const existing = this.store.quotas[key] ?? {
        userId,
        periodStart,
        creditsLimit,
        creditsUsed: 0,
      };
      existing.creditsLimit = creditsLimit;

      if (existing.creditsUsed + cost > existing.creditsLimit) {
        this.store.quotas[key] = existing;
        return {
          allowed: false,
          limit: existing.creditsLimit,
          used: existing.creditsUsed,
          remaining: Math.max(0, existing.creditsLimit - existing.creditsUsed),
          periodStart,
        };
      }

      existing.creditsUsed += cost;
      this.store.quotas[key] = existing;
      await this.persist();
      return {
        allowed: true,
        limit: existing.creditsLimit,
        used: existing.creditsUsed,
        remaining: Math.max(0, existing.creditsLimit - existing.creditsUsed),
        periodStart,
      };
    });
  }

  public async refundCredits(userId: string, periodStart: string, cost: number): Promise<void> {
    await this.init();
    await this.withLock(async () => {
      const key = `${userId}:${periodStart}`;
      const existing = this.store.quotas[key];
      if (!existing) return;
      existing.creditsUsed = Math.max(0, existing.creditsUsed - cost);
      await this.persist();
    });
  }

  public async getExactCache(key: string): Promise<AiCacheEntry | null> {
    await this.init();
    return this.withLock(async () => {
      const entry = this.store.caches[key];
      if (!entry) return null;
      if (Date.parse(entry.expiresAt) <= Date.now()) {
        delete this.store.caches[key];
        await this.persist();
        return null;
      }
      entry.hits += 1;
      await this.persist();
      return { ...entry };
    });
  }

  public async setExactCache(
    key: string,
    response: Record<string, unknown>,
    policyVersion: string,
    ttlSeconds: number,
  ): Promise<void> {
    await this.init();
    await this.withLock(async () => {
      this.store.caches[key] = {
        key,
        response,
        policyVersion,
        hits: 0,
        expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      };
      await this.persist();
    });
  }

  public async getPregeneratedHint(
    problemId: string,
    level: 0 | 1 | 2 | 3,
    locale: AiLocale,
  ): Promise<ProblemHintRecord | null> {
    await this.init();
    const key = `${problemId}:${level}:${locale}`;
    const entry = this.store.problemHints[key];
    return entry ? { ...entry } : null;
  }

  public async upsertPregeneratedHint(record: Omit<ProblemHintRecord, 'updatedAt'>): Promise<ProblemHintRecord> {
    await this.init();
    return this.withLock(async () => {
      const full: ProblemHintRecord = {
        ...record,
        updatedAt: new Date().toISOString(),
      };
      this.store.problemHints[`${record.problemId}:${record.level}:${record.locale}`] = full;
      await this.persist();
      return { ...full };
    });
  }

  public async listPregeneratedHints(problemId: string, locale: AiLocale): Promise<ProblemHintRecord[]> {
    await this.init();
    const out: ProblemHintRecord[] = [];
    for (const level of [0, 1, 2, 3] as const) {
      const hit = this.store.problemHints[`${problemId}:${level}:${locale}`];
      if (hit) out.push({ ...hit });
    }
    return out;
  }

  public async insertPregeneratedDraft(record: Omit<ProblemHintRecord, 'updatedAt' | 'reviewedBy'>): Promise<boolean> {
    await this.init();
    return this.withLock(async () => {
      const key = `${record.problemId}:${record.level}:${record.locale}`;
      if (this.store.problemHints[key]) return false;
      this.store.problemHints[key] = { ...record, reviewedBy: null, updatedAt: new Date().toISOString() };
      await this.persist();
      return true;
    });
  }

  public async approvePregeneratedHint(
    problemId: string, level: 0 | 1 | 2 | 3, locale: AiLocale, body: string, reviewer: string,
  ): Promise<boolean> {
    await this.init();
    return this.withLock(async () => {
      const hint = this.store.problemHints[`${problemId}:${level}:${locale}`];
      if (!hint || hint.reviewedBy || hint.body !== body) return false;
      hint.reviewedBy = reviewer;
      hint.updatedAt = new Date().toISOString();
      await this.persist();
      return true;
    });
  }

  public async searchSemanticConceptCache(
    embedding: number[],
    locale: AiLocale,
    policyVersion: string,
    minSimilarity: number,
  ): Promise<ConceptCacheEntry | null> {
    await this.init();
    const now = Date.now();
    let best: ConceptCacheEntry | null = null;
    let bestScore = -1;
    for (const item of this.store.conceptCache) {
      if (item.locale !== locale || item.policyVersion !== policyVersion) continue;
      if (Date.parse(item.expiresAt) <= now) continue;
      const score = cosineSimilarity(embedding, item.embedding);
      if (score >= minSimilarity && score > bestScore) {
        bestScore = score;
        best = { ...item, similarity: score };
      }
    }
    return best;
  }

  public async insertSemanticConceptCache(entry: Omit<ConceptCacheEntry, 'id' | 'similarity'>): Promise<void> {
    await this.init();
    await this.withLock(async () => {
      this.store.conceptCache.unshift({
        ...entry,
        id: crypto.randomUUID(),
      });
      if (this.store.conceptCache.length > 2000) {
        this.store.conceptCache = this.store.conceptCache.slice(0, 2000);
      }
      await this.persist();
    });
  }

  public async recordUsage(record: Omit<AiUsageRecord, 'id' | 'createdAt'>): Promise<AiUsageRecord> {
    await this.init();
    return this.withLock(async () => {
      const full: AiUsageRecord = {
        ...record,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      this.store.usages.unshift(full);
      if (this.store.usages.length > 5000) {
        this.store.usages = this.store.usages.slice(0, 5000);
      }
      await this.persist();
      return { ...full };
    });
  }

  public async getTodaySpendMicroUsd(): Promise<number> {
    await this.init();
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return this.store.usages
      .filter((u) => u.createdAt.startsWith(todayPrefix))
      .reduce((sum, u) => sum + u.costMicroUsd, 0);
  }

  public async getTelemetrySummary(): Promise<AiTelemetrySummary> {
    await this.init();
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const cacheHits: Record<CacheStatus, number> = {
      miss: 0,
      exact_hit: 0,
      semantic_hit: 0,
      pregenerated: 0,
      canned_refusal: 0,
    };
    const byFeature: Record<string, { requests: number; costMicroUsd: number }> = {};
    let totalCostMicroUsd = 0;
    let todayCostMicroUsd = 0;
    let escalationCount = 0;
    let cachedInputTokens = 0;

    for (const u of this.store.usages) {
      totalCostMicroUsd += u.costMicroUsd;
      if (u.createdAt.startsWith(todayPrefix)) todayCostMicroUsd += u.costMicroUsd;
      if (u.escalated) escalationCount += 1;
      cachedInputTokens += u.cachedInputTokens ?? 0;
      cacheHits[u.cacheStatus] = (cacheHits[u.cacheStatus] || 0) + 1;
      if (!byFeature[u.feature]) byFeature[u.feature] = { requests: 0, costMicroUsd: 0 };
      byFeature[u.feature].requests += 1;
      byFeature[u.feature].costMicroUsd += u.costMicroUsd;
    }

    return {
      totalRequests: this.store.usages.length,
      totalCostMicroUsd,
      todayCostMicroUsd,
      cacheHits,
      escalationCount,
      cachedInputTokens,
      byFeature,
    };
  }

  public async listHintReviewQueue() {
    await this.init();
    const counts = new Map<string, number>();
    for (const hint of Object.values(this.store.problemHints)) {
      if (hint.locale === 'en' && !hint.reviewedBy) counts.set(hint.problemId, (counts.get(hint.problemId) ?? 0) + 1);
    }
    return [...counts].sort(([left], [right]) => left.localeCompare(right)).map(([problemId, pending]) => ({ problemId, pending }));
  }

  public async listUsageCosts() {
    await this.init();
    const totals = new Map<string, { userId: string; requests: number; costMicroUsd: number }>();
    for (const usage of this.store.usages) {
      const total = totals.get(usage.userId) ?? { userId: usage.userId, requests: 0, costMicroUsd: 0 };
      total.requests++;
      total.costMicroUsd += usage.costMicroUsd;
      totals.set(usage.userId, total);
    }
    return [...totals.values()].sort((a, b) => b.costMicroUsd - a.costMicroUsd || a.userId.localeCompare(b.userId)).slice(0, 25);
  }

  public async listRecentUsage() {
    await this.init();
    return this.store.usages.slice(0, 25);
  }

  public async getRuntimeFlags(): Promise<AiRuntimeFlags> {
    await this.init();
    return {
      ...this.store.runtimeFlags,
      disabledModes: { ...this.store.runtimeFlags.disabledModes },
    };
  }

  public async setRuntimeFlags(patch: Partial<AiRuntimeFlags>): Promise<AiRuntimeFlags> {
    await this.init();
    return this.withLock(async () => {
      this.store.runtimeFlags = {
        ...this.store.runtimeFlags,
        ...patch,
        disabledModes: {
          ...this.store.runtimeFlags.disabledModes,
          ...(patch.disabledModes || {}),
        },
      };
      await this.persist();
      return this.getRuntimeFlags();
    });
  }

  public async createFeedback(
    entry: Omit<AiFeedbackRecord, 'id' | 'createdAt' | 'status'>,
  ): Promise<AiFeedbackRecord> {
    await this.init();
    return this.withLock(async () => {
      const full: AiFeedbackRecord = {
        ...entry,
        id: crypto.randomUUID(),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      this.store.feedback.unshift(full);
      await this.persist();
      return { ...full };
    });
  }

  public async usageBelongsTo(id: string, userId: string, feature: string): Promise<boolean> {
    await this.init();
    return this.store.usages.some(row => row.id === id && row.userId === userId && row.feature === feature);
  }

  public async listFeedback(status?: AiFeedbackRecord['status']): Promise<AiFeedbackRecord[]> {
    await this.init();
    return status
      ? this.store.feedback.filter((f) => f.status === status)
      : [...this.store.feedback];
  }

  public async listReports(status: AiFeedbackRecord['status'], offset: number, limit: number, id?: string): Promise<AiReport[]> {
    await this.init();
    const reports = this.store.feedback.filter(row => row.rating !== 'up' && row.status === status && (!id || row.id === id))
      .slice(offset, offset + limit);
    const ids = new Set(reports.map(report => report.usageId));
    const usages = new Map(this.store.usages.filter(usage => ids.has(usage.id)).map(usage => [usage.id, usage]));
    return reports.map(report => {
      const usage = usages.get(report.usageId ?? '');
      return reportWithUsage(report, usage?.userId === report.userId && usage.feature === report.feature ? usageMetadata(usage) : undefined);
    });
  }

  public async updateReport(id: string, from: AiFeedbackRecord['status'], to: AiFeedbackRecord['status']): Promise<boolean> {
    await this.init();
    return this.withLock(async () => {
      const report = this.store.feedback.find(row => row.id === id && row.rating !== 'up' && row.status === from);
      if (!report) return false;
      report.status = to;
      await this.persist();
      return true;
    });
  }
}

/**
 * PostgreSQL + pgvector repository backed by PrismaClient for production deployments.
 */
export class PostgresAiRepository implements AiRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async init(): Promise<void> {
    // Connectivity and migrations are verified on server startup.
  }

  public async upsertPolicyVersion(version: string, contentSha256: string): Promise<AiPolicyVersionRecord> {
    const row = await this.prisma.aiPolicyVersion.upsert({
      where: { version },
      update: { contentSha256 },
      create: { version, contentSha256 },
    });
    return {
      version: row.version,
      contentSha256: row.contentSha256,
      createdAt: row.createdAt.toISOString(),
    };
  }

  public async getQuota(userId: string, periodStart: string, defaultLimit: number): Promise<AiQuotaRecord> {
    const date = new Date(`${periodStart}T00:00:00.000Z`);
    const row = await this.prisma.aiQuota.upsert({
      where: { userId_periodStart: { userId, periodStart: date } },
      update: { creditsLimit: defaultLimit },
      create: { userId, periodStart: date, creditsLimit: defaultLimit, creditsUsed: 0 },
    });
    return {
      userId: row.userId,
      periodStart,
      creditsLimit: row.creditsLimit,
      creditsUsed: row.creditsUsed,
    };
  }

  public reserveAutocompleteQuotaAtomic(userId: string, utcDay: string, dailyLimit: number) {
    // Postgres stores the period in a DATE column. The namespaced user ID isolates daily quotas.
    return this.reserveCreditsAtomic(`autocomplete:${userId}`, utcDay, dailyLimit, 1);
  }

  public async reserveCreditsAtomic(
    userId: string,
    periodStart: string,
    creditsLimit: number,
    cost: number,
  ): Promise<CreditReservationResult> {
    await this.prisma.$executeRaw`
      INSERT INTO "ai_quota" ("user_id", "period_start", "credits_limit", "credits_used")
      VALUES (${userId}, ${periodStart}::date, ${creditsLimit}, 0)
      ON CONFLICT ("user_id", "period_start")
      DO UPDATE SET "credits_limit" = EXCLUDED."credits_limit"
    `;

    const updated = await this.prisma.$queryRaw<Array<{ remaining: number; credits_used: number; credits_limit: number }>>`
      UPDATE "ai_quota"
      SET "credits_used" = "credits_used" + ${cost}
      WHERE "user_id" = ${userId}
        AND "period_start" = ${periodStart}::date
        AND "credits_used" + ${cost} <= "credits_limit"
      RETURNING ("credits_limit" - "credits_used") AS remaining, "credits_used", "credits_limit"
    `;

    if (updated.length === 0) {
      const quota = await this.getQuota(userId, periodStart, creditsLimit);
      return {
        allowed: false,
        limit: quota.creditsLimit,
        used: quota.creditsUsed,
        remaining: Math.max(0, quota.creditsLimit - quota.creditsUsed),
        periodStart,
      };
    }

    return {
      allowed: true,
      limit: Number(updated[0].credits_limit),
      used: Number(updated[0].credits_used),
      remaining: Math.max(0, Number(updated[0].remaining)),
      periodStart,
    };
  }

  public async refundCredits(userId: string, periodStart: string, cost: number): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "ai_quota"
      SET "credits_used" = GREATEST(0, "credits_used" - ${cost})
      WHERE "user_id" = ${userId} AND "period_start" = ${periodStart}::date
    `;
  }

  public async getExactCache(key: string): Promise<AiCacheEntry | null> {
    const row = await this.prisma.aiCache.findUnique({ where: { key } });
    if (!row) return null;
    if (row.expiresAt.getTime() <= Date.now()) {
      await this.prisma.aiCache.delete({ where: { key } }).catch(() => {});
      return null;
    }
    const updated = await this.prisma.aiCache.update({
      where: { key },
      data: { hits: { increment: 1 } },
    });
    return {
      key: updated.key,
      response: updated.response as Record<string, unknown>,
      policyVersion: updated.policyVersion,
      hits: updated.hits,
      expiresAt: updated.expiresAt.toISOString(),
    };
  }

  public async setExactCache(
    key: string,
    response: Record<string, unknown>,
    policyVersion: string,
    ttlSeconds: number,
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await this.prisma.aiCache.upsert({
      where: { key },
      update: { response: response as any, policyVersion, hits: 0, expiresAt },
      create: { key, response: response as any, policyVersion, hits: 0, expiresAt },
    });
  }

  public async getPregeneratedHint(
    problemId: string,
    level: 0 | 1 | 2 | 3,
    locale: AiLocale,
  ): Promise<ProblemHintRecord | null> {
    const row = await this.prisma.problemHint.findUnique({
      where: { problemId_level_locale: { problemId, level, locale } },
    });
    if (!row) return null;
    return {
      problemId: row.problemId,
      level: row.level as 0 | 1 | 2 | 3,
      locale: row.locale as AiLocale,
      body: row.body,
      reviewedBy: row.reviewedBy,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  public async upsertPregeneratedHint(record: Omit<ProblemHintRecord, 'updatedAt'>): Promise<ProblemHintRecord> {
    const row = await this.prisma.problemHint.upsert({
      where: {
        problemId_level_locale: {
          problemId: record.problemId,
          level: record.level,
          locale: record.locale,
        },
      },
      update: {
        body: record.body,
        reviewedBy: record.reviewedBy,
        updatedAt: new Date(),
      },
      create: {
        problemId: record.problemId,
        level: record.level,
        locale: record.locale,
        body: record.body,
        reviewedBy: record.reviewedBy,
      },
    });
    return {
      problemId: row.problemId,
      level: row.level as 0 | 1 | 2 | 3,
      locale: row.locale as AiLocale,
      body: row.body,
      reviewedBy: row.reviewedBy,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  public async listPregeneratedHints(problemId: string, locale: AiLocale): Promise<ProblemHintRecord[]> {
    const rows = await this.prisma.problemHint.findMany({
      where: { problemId, locale },
      orderBy: { level: 'asc' },
    });
    return rows.map((row) => ({
      problemId: row.problemId,
      level: row.level as 0 | 1 | 2 | 3,
      locale: row.locale as AiLocale,
      body: row.body,
      reviewedBy: row.reviewedBy,
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  public async insertPregeneratedDraft(record: Omit<ProblemHintRecord, 'updatedAt' | 'reviewedBy'>): Promise<boolean> {
    const inserted = await this.prisma.problemHint.createMany({
      data: { ...record, reviewedBy: null },
      skipDuplicates: true,
    });
    return inserted.count === 1;
  }

  public async approvePregeneratedHint(
    problemId: string, level: 0 | 1 | 2 | 3, locale: AiLocale, body: string, reviewer: string,
  ): Promise<boolean> {
    const updated = await this.prisma.problemHint.updateMany({
      where: { problemId, level, locale, body, reviewedBy: null },
      data: { reviewedBy: reviewer, updatedAt: new Date() },
    });
    return updated.count === 1;
  }

  public async searchSemanticConceptCache(
    embedding: number[],
    locale: AiLocale,
    policyVersion: string,
    minSimilarity: number,
  ): Promise<ConceptCacheEntry | null> {
    const vectorLiteral = `[${embedding.join(',')}]`;
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: bigint;
        question: string;
        answer: string;
        locale: string;
        policy_version: string;
        expires_at: Date;
        similarity: number;
      }>
    >`
      SELECT id, question, answer, locale, policy_version, expires_at,
             1 - (embedding <=> ${vectorLiteral}::vector) AS similarity
      FROM "ai_concept_cache"
      WHERE "locale" = ${locale}
        AND "policy_version" = ${policyVersion}
        AND "expires_at" > NOW()
        AND (1 - (embedding <=> ${vectorLiteral}::vector)) >= ${minSimilarity}
      ORDER BY embedding <=> ${vectorLiteral}::vector
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      question: row.question,
      embedding: [],
      answer: row.answer,
      locale: row.locale as AiLocale,
      policyVersion: row.policy_version,
      expiresAt: row.expires_at.toISOString(),
      similarity: Number(row.similarity),
    };
  }

  public async insertSemanticConceptCache(entry: Omit<ConceptCacheEntry, 'id' | 'similarity'>): Promise<void> {
    const vectorLiteral = `[${entry.embedding.join(',')}]`;
    await this.prisma.$executeRaw`
      INSERT INTO "ai_concept_cache" ("question", "embedding", "answer", "locale", "policy_version", "expires_at")
      VALUES (${entry.question}, ${vectorLiteral}::vector, ${entry.answer}, ${entry.locale}, ${entry.policyVersion}, ${new Date(entry.expiresAt)})
    `;
  }

  public async recordUsage(record: Omit<AiUsageRecord, 'id' | 'createdAt'>): Promise<AiUsageRecord> {
    const row = await this.prisma.aiUsage.create({
      data: {
        userId: record.userId,
        sessionId: record.sessionId ?? null,
        feature: record.feature,
        provider: record.provider,
        model: record.model,
        tier: record.tier,
        inputTokens: record.inputTokens,
        cachedInputTokens: record.cachedInputTokens,
        outputTokens: record.outputTokens,
        reasoningTokens: record.reasoningTokens,
        costMicroUsd: BigInt(record.costMicroUsd),
        cacheStatus: record.cacheStatus,
        verified: record.verified,
        escalated: record.escalated,
        ruleIds: record.ruleIds,
        policyVersion: record.policyVersion,
        latencyMs: record.latencyMs,
      },
    });
    return {
      ...record,
      id: String(row.id),
      createdAt: row.createdAt.toISOString(),
    };
  }

  public async getTodaySpendMicroUsd(): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const agg = await this.prisma.aiUsage.aggregate({
      where: { createdAt: { gte: startOfDay } },
      _sum: { costMicroUsd: true },
    });
    return Number(agg._sum.costMicroUsd ?? 0);
  }

  public async getTelemetrySummary(): Promise<AiTelemetrySummary> {
    const todayCostMicroUsd = await this.getTodaySpendMicroUsd();
    const [totals, byCache, byFeatureRows, escalations] = await Promise.all([
      this.prisma.aiUsage.aggregate({
        _count: { _all: true },
        _sum: { costMicroUsd: true, cachedInputTokens: true },
      }),
      this.prisma.aiUsage.groupBy({
        by: ['cacheStatus'],
        _count: { _all: true },
      }),
      this.prisma.aiUsage.groupBy({
        by: ['feature'],
        _count: { _all: true },
        _sum: { costMicroUsd: true },
      }),
      this.prisma.aiUsage.count({ where: { escalated: true } }),
    ]);

    const cacheHits: Record<CacheStatus, number> = {
      miss: 0,
      exact_hit: 0,
      semantic_hit: 0,
      pregenerated: 0,
      canned_refusal: 0,
    };
    for (const row of byCache) {
      cacheHits[row.cacheStatus as CacheStatus] = row._count._all;
    }

    const byFeature: Record<string, { requests: number; costMicroUsd: number }> = {};
    for (const row of byFeatureRows) {
      byFeature[row.feature] = {
        requests: row._count._all,
        costMicroUsd: Number(row._sum.costMicroUsd ?? 0),
      };
    }

    return {
      totalRequests: totals._count._all,
      totalCostMicroUsd: Number(totals._sum.costMicroUsd ?? 0),
      todayCostMicroUsd,
      cacheHits,
      escalationCount: escalations,
      cachedInputTokens: totals._sum.cachedInputTokens ?? 0,
      byFeature,
    };
  }

  public async listHintReviewQueue() {
    const rows = await this.prisma.problemHint.groupBy({
      by: ['problemId'], where: { locale: 'en', reviewedBy: null }, _count: { _all: true },
      orderBy: { problemId: 'asc' },
    });
    return rows.map(row => ({ problemId: row.problemId, pending: row._count._all }));
  }

  public async listUsageCosts() {
    const rows = await this.prisma.aiUsage.groupBy({
      by: ['userId'], _count: { _all: true }, _sum: { costMicroUsd: true },
      orderBy: [{ _sum: { costMicroUsd: 'desc' } }, { userId: 'asc' }], take: 25,
    });
    return rows.map(row => ({ userId: row.userId, requests: row._count._all, costMicroUsd: Number(row._sum.costMicroUsd ?? 0) }));
  }

  public async listRecentUsage(): Promise<AiUsageRecord[]> {
    const rows = await this.prisma.aiUsage.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 25 });
    return rows.map(row => ({
      ...row, id: String(row.id), costMicroUsd: Number(row.costMicroUsd),
      createdAt: row.createdAt.toISOString(), sessionId: row.sessionId ?? undefined,
      latencyMs: row.latencyMs ?? 0, feature: row.feature as AiUsageRecord['feature'],
      provider: row.provider as AiUsageRecord['provider'], tier: row.tier as AiUsageRecord['tier'],
      cacheStatus: row.cacheStatus as CacheStatus,
    }));
  }

  public async getRuntimeFlags(): Promise<AiRuntimeFlags> {
    const row = await this.prisma.aiRuntimeFlag.findUnique({ where: { key: 'runtime' } });
    if (!row) return DEFAULT_RUNTIME_FLAGS();
    const val = row.value as Partial<AiRuntimeFlags>;
    return {
      ...DEFAULT_RUNTIME_FLAGS(),
      ...val,
      disabledModes: { ...(val.disabledModes || {}) },
    };
  }

  public async setRuntimeFlags(patch: Partial<AiRuntimeFlags>, updatedBy: string): Promise<AiRuntimeFlags> {
    const defaults = DEFAULT_RUNTIME_FLAGS();
    const { disabledModes = {}, ...settings } = patch;
    const initial = JSON.stringify({ ...defaults, ...settings, disabledModes });
    const changes = JSON.stringify(settings);
    const modes = JSON.stringify(disabledModes);
    const [row] = await this.prisma.$queryRaw<Array<{ value: Partial<AiRuntimeFlags> }>>`
      INSERT INTO ai_runtime_flag (key, value, updated_by, updated_at)
      VALUES ('runtime', ${initial}::jsonb, ${updatedBy}, NOW())
      ON CONFLICT (key) DO UPDATE SET
        value = ai_runtime_flag.value || ${changes}::jsonb || jsonb_build_object(
          'disabledModes', COALESCE(ai_runtime_flag.value->'disabledModes', '{}'::jsonb) || ${modes}::jsonb
        ),
        updated_by = EXCLUDED.updated_by, updated_at = NOW()
      RETURNING value
    `;
    return { ...defaults, ...row.value };
  }

  public async createFeedback(
    entry: Omit<AiFeedbackRecord, 'id' | 'createdAt' | 'status'>,
  ): Promise<AiFeedbackRecord> {
    const row = await this.prisma.aiFeedback.create({
      data: {
        userId: entry.userId,
        usageId: entry.usageId ?? null,
        feature: entry.feature,
        problemId: entry.problemId ?? null,
        rating: entry.rating,
        reason: entry.reason ?? null,
        status: 'open',
      },
    });
    return {
      id: row.id,
      userId: row.userId,
      usageId: row.usageId ?? undefined,
      feature: row.feature,
      problemId: row.problemId ?? undefined,
      rating: row.rating as AiFeedbackRecord['rating'],
      reason: row.reason ?? undefined,
      status: row.status as AiFeedbackRecord['status'],
      createdAt: row.createdAt.toISOString(),
    };
  }

  public async usageBelongsTo(id: string, userId: string, feature: string): Promise<boolean> {
    if (!/^\d{1,19}$/.test(id) || BigInt(id) > 9_223_372_036_854_775_807n) return false;
    const row = await this.prisma.aiUsage.findFirst({ where: { id: BigInt(id), userId, feature }, select: { id: true } });
    return Boolean(row);
  }

  public async listFeedback(status?: AiFeedbackRecord['status']): Promise<AiFeedbackRecord[]> {
    const rows = await this.prisma.aiFeedback.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      usageId: row.usageId ?? undefined,
      feature: row.feature,
      problemId: row.problemId ?? undefined,
      rating: row.rating as AiFeedbackRecord['rating'],
      reason: row.reason ?? undefined,
      status: row.status as AiFeedbackRecord['status'],
      createdAt: row.createdAt.toISOString(),
    }));
  }

  public async listReports(status: AiFeedbackRecord['status'], offset: number, limit: number, id?: string): Promise<AiReport[]> {
    const reports = await this.prisma.aiFeedback.findMany({
      where: { id, status, rating: { in: ['down', 'flag'] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: offset, take: limit,
    });
    const ids = reports.flatMap(report => report.usageId && /^\d{1,19}$/.test(report.usageId)
      && BigInt(report.usageId) <= 9_223_372_036_854_775_807n ? [BigInt(report.usageId)] : []);
    const usages = new Map((await this.prisma.aiUsage.findMany({ where: { id: { in: ids } } }))
      .map(usage => [String(usage.id), usage]));
    return reports.map(report => {
      const usage = usages.get(report.usageId ?? '');
      return reportWithUsage({
        ...report, status, createdAt: report.createdAt.toISOString(),
        rating: report.rating as AiReport['rating'], usageId: report.usageId ?? undefined,
        problemId: report.problemId ?? undefined, reason: report.reason ?? undefined,
      }, usage?.userId === report.userId && usage.feature === report.feature ? {
        sessionId: usage.sessionId ?? undefined, cacheStatus: usage.cacheStatus as CacheStatus,
        provider: usage.provider as AiUsageRecord['provider'], model: usage.model, ruleIds: usage.ruleIds,
        policyVersion: usage.policyVersion, createdAt: usage.createdAt.toISOString(),
      } : undefined);
    });
  }

  public async updateReport(id: string, from: AiFeedbackRecord['status'], to: AiFeedbackRecord['status']): Promise<boolean> {
    const result = await this.prisma.aiFeedback.updateMany({
      where: { id, status: from, rating: { in: ['down', 'flag'] } }, data: { status: to },
    });
    return result.count === 1;
  }
}

let cachedRepo: AiRepository | null = null;
let cachedMode: 'postgres' | 'json' | null = null;

export function getAiRepository(): AiRepository {
  const prisma = contentDatabase();
  const desiredMode = prisma ? 'postgres' : 'json';
  if (!cachedRepo || cachedMode !== desiredMode) {
    cachedRepo = prisma ? new PostgresAiRepository(prisma) : new JsonAiRepository(config.ai.storePath);
    cachedMode = desiredMode;
  }
  return cachedRepo;
}

export function resetAiRepositoryForTests(): void {
  cachedRepo = null;
  cachedMode = null;
}
