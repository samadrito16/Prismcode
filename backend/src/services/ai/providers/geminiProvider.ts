import { createHash } from 'node:crypto';
import { ApiError, GoogleGenAI, ThinkingLevel, type GenerateContentConfig } from '@google/genai';
import { config } from '../../../config.js';
import { estimateTokens } from '../contextBuilder.js';
import type { ModelTier } from '../types.js';
import {
  calculateCostMicroUsd,
  type AiProvider,
  type GenerateParams,
  type GenerateResult,
} from './types.js';

const PREFIX_TTL_MS = 60_000;
const MAX_TRACKED_PREFIXES = 128;

interface PrefixCacheEntry {
  expiresAt: number;
  name?: Promise<string | undefined>;
}

export class GeminiProvider implements AiProvider {
  public readonly name = 'gemini' as const;
  private client: GoogleGenAI | null = null;
  private readonly promptPrefixes = new Map<string, PrefixCacheEntry>();
  private cacheCreationBlockedUntil = 0;

  public isConfigured(): boolean {
    return Boolean(config.ai.geminiApiKey);
  }

  private getClient(): GoogleGenAI {
    if (!config.ai.geminiApiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    this.client ??= new GoogleGenAI({ apiKey: config.ai.geminiApiKey });
    return this.client;
  }

  private resolveModel(tier: ModelTier): string {
    return config.ai.models.gemini[tier];
  }

  private cachedPrefix(client: GoogleGenAI, model: string, instruction: string): PrefixCacheEntry | undefined {
    // Use headroom above Gemini's token minimum because the local estimate is character based.
    if (!/^(?:models\/)?gemini-(?:2\.5|3\.)/.test(model) || estimateTokens(instruction) < 1150) return;
    const now = Date.now();
    const key = createHash('sha256').update(JSON.stringify([model, instruction])).digest('hex');
    const entry = this.promptPrefixes.get(key);
    if (!entry || entry.expiresAt <= now) {
      if (now < this.cacheCreationBlockedUntil) return;
      this.promptPrefixes.delete(key);
      if (this.promptPrefixes.size >= MAX_TRACKED_PREFIXES) {
        const oldest = this.promptPrefixes.keys().next();
        if (!oldest.done) this.promptPrefixes.delete(oldest.value);
      }
      // Record the first request and create remote storage only when the same prefix repeats.
      this.promptPrefixes.set(key, { expiresAt: now + PREFIX_TTL_MS });
      return;
    }
    if (!entry.name) {
      if (now < this.cacheCreationBlockedUntil) return;
      entry.expiresAt = now + PREFIX_TTL_MS - 5_000;
      entry.name = client.caches.create({
        model,
        config: {
          systemInstruction: instruction,
          ttl: '60s',
          httpOptions: { apiVersion: 'v1beta' },
          abortSignal: AbortSignal.timeout(4000),
        },
      }).then(cache => cache.name).catch(error => {
        if (error instanceof ApiError && [403, 429].includes(error.status)) {
          this.cacheCreationBlockedUntil = Date.now() + 300_000;
        }
        return undefined;
      });
    }
    return entry;
  }

  public async generate(params: GenerateParams): Promise<GenerateResult> {
    const client = this.getClient();
    const model = this.resolveModel(params.tier);

    const systemParts = [params.systemStaticPrefix];
    if (params.problemStaticContext) {
      systemParts.push(params.problemStaticContext);
    }

    const contents = params.dynamicMessages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const thinkingBudget =
      params.reasoningEffort === 'high' ? 2048 : params.reasoningEffort === 'medium' ? 512 : 0;

    const systemInstruction = systemParts.join('\n\n');
    const generationConfig: GenerateContentConfig = {
      systemInstruction,
      maxOutputTokens: params.maxOutputTokens,
      temperature: params.temperature ?? 0.2,
      abortSignal: params.signal,
    };

    if (/^(?:models\/)?gemini-3[.-]/.test(model)) {
      const thinkingLevel = params.reasoningEffort === 'high' ? ThinkingLevel.HIGH
        : params.reasoningEffort === 'medium' && !model.includes('3.1-pro') ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW;
      generationConfig.thinkingConfig = { thinkingLevel };
      if (params.jsonSchema) {
        // Gemini draws its internal reasoning and its patch JSON from the same output budget.
        const reasoningAllowance = thinkingLevel === ThinkingLevel.HIGH ? 3072
          : thinkingLevel === ThinkingLevel.MEDIUM ? 1536 : 512;
        generationConfig.maxOutputTokens = params.maxOutputTokens + reasoningAllowance;
      }
    } else if (!model.includes('lite')) {
      generationConfig.thinkingConfig = { thinkingBudget };
    }
    if (params.jsonSchema) {
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseJsonSchema = params.jsonSchema;
    }

    const prefix = params.cacheSystemPrefix && !params.signal?.aborted
      ? this.cachedPrefix(client, model, systemInstruction) : undefined;
    const cachedContent = await prefix?.name;
    const generate = async (generationOptions: GenerateContentConfig) => {
      const request = { model, contents, config: generationOptions };
      return params.onToken
        ? await client.models.generateContentStream(request)
        : [await client.models.generateContent(request)];
    };
    let responses;
    try {
      responses = await generate(cachedContent
        ? { ...generationConfig, systemInstruction: undefined, cachedContent, httpOptions: { apiVersion: 'v1beta' } }
        : generationConfig);
    } catch (error) {
      if (!prefix || !cachedContent || params.signal?.aborted
        || !(error instanceof ApiError) || ![400, 403, 404].includes(error.status)) throw error;
      prefix.name = Promise.resolve(undefined);
      responses = await generate(generationConfig);
    }

    let fullText = '';
    let inputTokens = 0;
    let cachedInputTokens = 0;
    let outputTokens = 0;
    let reasoningTokens = 0;

    for await (const chunk of responses) {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const delta = chunk.text || '';
      if (delta) {
        fullText += delta;
        params.onToken?.(delta);
      }
      const usage = chunk.usageMetadata;
      if (usage) {
        inputTokens = usage.promptTokenCount ?? inputTokens;
        cachedInputTokens = usage.cachedContentTokenCount ?? cachedInputTokens;
        outputTokens = usage.candidatesTokenCount ?? outputTokens;
        reasoningTokens = usage.thoughtsTokenCount ?? reasoningTokens;
      }
    }

    return {
      text: fullText,
      provider: 'gemini',
      model,
      tier: params.tier,
      inputTokens,
      cachedInputTokens,
      outputTokens,
      reasoningTokens,
      costMicroUsd: calculateCostMicroUsd(
        model,
        inputTokens,
        cachedInputTokens,
        outputTokens,
        reasoningTokens,
      ),
    };
  }

  public async embed(text: string, signal?: AbortSignal): Promise<number[]> {
    const client = this.getClient();
    const model = config.ai.models.gemini.embedding;
    const usesTaskPrompt = /^(?:models\/)?gemini-embedding-2(?:$|-)/.test(model);
    const res = await client.models.embedContent({
      model,
      contents: usesTaskPrompt ? 'task: sentence similarity | query: ' + text : text,
      config: { outputDimensionality: 1024, abortSignal: signal,
        ...(!usesTaskPrompt && { taskType: 'SEMANTIC_SIMILARITY' }) },
    });
    const values = res.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error('Gemini embedding returned empty vector');
    }
    return values;
  }
}
