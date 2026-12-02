import Anthropic from '@anthropic-ai/sdk';
import { config } from '../../../config.js';
import type { ModelTier } from '../types.js';
import {
  calculateCostMicroUsd,
  type AiProvider,
  type GenerateParams,
  type GenerateResult,
} from './types.js';

export class AnthropicProvider implements AiProvider {
  public readonly name = 'anthropic' as const;
  private client: Anthropic | null = null;

  public isConfigured(): boolean {
    return Boolean(config.ai.anthropicApiKey);
  }

  private getClient(): Anthropic {
    if (!config.ai.anthropicApiKey) {
      throw new Error('ANTHROPIC_API_KEY is not configured');
    }
    this.client ??= new Anthropic({ apiKey: config.ai.anthropicApiKey });
    return this.client;
  }

  private resolveModel(tier: ModelTier): string {
    return config.ai.models.anthropic[tier];
  }

  public async generate(params: GenerateParams): Promise<GenerateResult> {
    const client = this.getClient();
    const model = this.resolveModel(params.tier);

    // Place explicit prompt-cache breakpoints after static constitution+mode and static problem statement
    const systemBlocks: Array<{
      type: 'text';
      text: string;
      cache_control?: { type: 'ephemeral' };
    }> = [
      {
        type: 'text',
        text: params.systemStaticPrefix,
        cache_control: { type: 'ephemeral' },
      },
    ];

    if (params.problemStaticContext) {
      systemBlocks.push({
        type: 'text',
        text: params.problemStaticContext,
        cache_control: { type: 'ephemeral' },
      });
    }

    if (params.jsonSchema) {
      systemBlocks.push({
        type: 'text',
        text: `Respond strictly with valid JSON matching this schema:\n${JSON.stringify(params.jsonSchema)}`,
      });
    }

    const stream = client.messages.stream(
      {
        model,
        max_tokens: params.maxOutputTokens + (params.reasoningEffort === 'high' ? 1500 : 0),
        temperature: params.reasoningEffort === 'high' ? 1 : (params.temperature ?? 0.2),
        system: systemBlocks as any,
        ...(params.stopSequences ? { stop_sequences: params.stopSequences } : {}),
        messages: params.dynamicMessages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        ...(params.reasoningEffort === 'high'
          ? { thinking: { type: 'enabled', budget_tokens: 1500 } }
          : {}),
      } as any,
      { signal: params.signal },
    );

    let fullText = '';
    for await (const event of stream) {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        const delta = event.delta.text;
        fullText += delta;
        params.onToken?.(delta);
      }
    }

    const finalMsg = await stream.finalMessage();
    const usage = finalMsg.usage as unknown as {
      input_tokens?: number;
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
      output_tokens?: number;
    };

    const inputTokens =
      (usage?.input_tokens ?? 0) +
      (usage?.cache_read_input_tokens ?? 0) +
      (usage?.cache_creation_input_tokens ?? 0);
    const cachedInputTokens = usage?.cache_read_input_tokens ?? 0;
    const outputTokens = usage?.output_tokens ?? 0;

    return {
      text: fullText,
      provider: 'anthropic',
      model,
      tier: params.tier,
      inputTokens,
      cachedInputTokens,
      outputTokens,
      reasoningTokens: 0,
      costMicroUsd: calculateCostMicroUsd(model, inputTokens, cachedInputTokens, outputTokens),
    };
  }
}
