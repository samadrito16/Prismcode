import { GoogleGenAI } from '@google/genai';
import { config } from '../../../config.js';
import type { ModelTier } from '../types.js';
import {
  calculateCostMicroUsd,
  type AiProvider,
  type GenerateParams,
  type GenerateResult,
} from './types.js';

export class GeminiProvider implements AiProvider {
  public readonly name = 'gemini' as const;
  private client: GoogleGenAI | null = null;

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

    const generationConfig: Record<string, unknown> = {
      systemInstruction: systemParts.join('\n\n'),
      maxOutputTokens: params.maxOutputTokens,
      temperature: params.temperature ?? 0.2,
      abortSignal: params.signal,
    };

    if (!model.includes('lite')) {
      generationConfig.thinkingConfig = { thinkingBudget };
    }
    if (params.jsonSchema) {
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseSchema = params.jsonSchema;
    }

    const stream = await client.models.generateContentStream({
      model,
      contents,
      config: generationConfig as any,
    });

    let fullText = '';
    let inputTokens = 0;
    let cachedInputTokens = 0;
    let outputTokens = 0;
    let reasoningTokens = 0;

    for await (const chunk of stream) {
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

  public async embed(text: string): Promise<number[]> {
    const client = this.getClient();
    const res = await client.models.embedContent({
      model: config.ai.models.gemini.embedding,
      contents: text,
      config: { outputDimensionality: 1024 } as any,
    });
    const values = res.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error('Gemini embedding returned empty vector');
    }
    return values;
  }
}
