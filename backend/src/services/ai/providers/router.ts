import { config } from '../../../config.js';
import type { AiMode, AiProviderName, ModelTier, ServerFacts } from '../types.js';
import { AnthropicProvider } from './anthropicProvider.js';
import { GeminiProvider } from './geminiProvider.js';
import type { AiProvider, GenerateParams, GenerateResult, ReasoningEffort } from './types.js';

export function selectTierForRequest(facts: ServerFacts, codeLength = 0): ModelTier {
  const isPaid = facts.userPlan === 'pro' || facts.userPlan === 'premium';
  if (facts.mode === 'repo_fix' || facts.mode === 'role_specific') {
    return codeLength > 4000 ? 'frontier' : 'mid';
  }
  if (isPaid && (facts.mode === 'counterexample' || facts.mode === 'adaptive_coach')) {
    return 'frontier';
  }
  if (facts.mode === 'site_help' || facts.mode === 'concept' || facts.mode === 'explain_trace') {
    return 'mid';
  }
  return 'mid';
}

export function selectReasoningEffort(mode: AiMode, tier: ModelTier): ReasoningEffort {
  if (tier === 'frontier' || mode === 'repo_fix') return 'high';
  if (mode === 'debrief' || mode === 'find_bug' || mode === 'fix' || mode === 'counterexample') return 'medium';
  return 'low';
}

export class ModelRouter {
  private providers: Record<AiProviderName, AiProvider>;

  constructor(customProviders?: Partial<Record<AiProviderName, AiProvider>>) {
    this.providers = {
      gemini: customProviders?.gemini ?? new GeminiProvider(),
      anthropic: customProviders?.anthropic ?? new AnthropicProvider(),
    };
  }

  public getProviderOrder(): AiProvider[] {
    const primary = this.providers[config.ai.primaryProvider];
    const order: AiProvider[] = [];
    if (primary?.isConfigured()) order.push(primary);
    if (config.ai.fallbackProvider !== 'none') {
      const fallback = this.providers[config.ai.fallbackProvider];
      if (fallback && fallback !== primary && fallback.isConfigured()) {
        order.push(fallback);
      }
    }
    return order;
  }

  public hasAnyConfiguredProvider(): boolean {
    return this.getProviderOrder().length > 0;
  }

  public async generateWithFailover(params: GenerateParams): Promise<GenerateResult> {
    const order = this.getProviderOrder();
    if (order.length === 0) {
      throw new Error('NO_AI_PROVIDER_CONFIGURED');
    }

    let lastErr: unknown;
    for (const provider of order) {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        return await provider.generate(params);
      } catch (err: any) {
        if (err?.name === 'AbortError' || params.signal?.aborted) {
          throw err;
        }
        lastErr = err;
        console.warn(`[ModelRouter] Provider '${provider.name}' failed:`, err?.message || err);
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  public async embed(text: string, signal?: AbortSignal): Promise<number[] | null> {
    for (const provider of this.getProviderOrder()) {
      if (provider.embed) {
        try {
          signal?.throwIfAborted();
          return await provider.embed(text, signal);
        } catch {
          signal?.throwIfAborted();
          continue;
        }
      }
    }
    return null;
  }
}

export const defaultModelRouter = new ModelRouter();
