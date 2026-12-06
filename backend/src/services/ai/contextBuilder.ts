import crypto from 'node:crypto';
import { buildSystemStaticPrefix, buildTrustedServerFactsBlock } from '../../ai/prompts.js';
import type { AiMessage } from './providers/types.js';
import type { ServerFacts } from './types.js';

export const SECTION_TOKEN_BUDGETS = {
  statement: 1000,
  code: 3000,
  logs: 1000,
  repo: 6000,
  history: 1500,
  userPrompt: 1000,
} as const;

export function normalizeCodeForCache(code: string): string {
  return code.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 3.5);
}

export function trimToTokenBudget(text: string, maxTokens: number): string {
  if (!text) return '';
  const maxChars = Math.floor(maxTokens * 3.5);
  if (text.length <= maxChars) return text;
  const suffix = '\n...[trimmed to context budget]';
  return text.slice(0, Math.max(0, maxChars - suffix.length)) + suffix;
}

/**
 * Strips repeated log lines while retaining first failure and tail lines (Lever 3).
 */
export function distillLogs(rawLogs: string, maxTokens = SECTION_TOKEN_BUDGETS.logs): string {
  if (!rawLogs) return '';
  const lines = rawLogs.replace(/\r\n/g, '\n').split('\n');
  const deduped: string[] = [];
  let lastLine = '';
  let repeatCount = 0;

  for (const line of lines) {
    if (line === lastLine) {
      repeatCount++;
      continue;
    }
    if (repeatCount > 0) {
      deduped.push(`... (repeated ${repeatCount} more times)`);
      repeatCount = 0;
    }
    deduped.push(line);
    lastLine = line;
  }
  if (repeatCount > 0) {
    deduped.push(`... (repeated ${repeatCount} more times)`);
  }

  return trimToTokenBudget(deduped.join('\n'), maxTokens);
}

/**
 * Exact cache key per Constitution Appendix D.
 * Normalises line endings and trailing spaces only; never renames user variables.
 */
export function computeExactCacheKey(params: {
  facts: ServerFacts;
  code?: string;
  userPrompt: string;
  failureSignature?: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        params.facts.policyVersion,
        params.facts.userId,
        params.facts.mode,
        params.facts.problemId || '',
        params.facts.effectiveHintLevel,
        params.facts.masteryDiagnosed ?? null,
        params.facts.locale,
        params.facts.language || '',
        params.failureSignature || '',
        normalizeCodeForCache(params.code || ''),
        normalizeCodeForCache(params.userPrompt),
      ]),
    )
    .digest('hex');
}

export function wrapUntrustedBlock(label: string, content: string, nonce: string): string {
  return `[[UNTRUSTED-${nonce} source="${label}"]]\n${content}\n[[/UNTRUSTED-${nonce}]]`;
}

export interface BuiltPromptPayload {
  nonce: string;
  systemStaticPrefix: string;
  problemStaticContext?: string;
  dynamicMessages: AiMessage[];
  estimatedInputTokens: number;
}

export function buildContextPrompt(params: {
  facts: ServerFacts;
  includeWorkspaceGuidance?: boolean;
  problemStaticBrief?: string;
  userPrompt: string;
  userCode?: string;
  logs?: string;
  repoSlices?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): BuiltPromptPayload {
  const nonce = crypto.randomBytes(8).toString('hex');
  const systemStaticPrefix = buildSystemStaticPrefix(params.facts.mode, params.includeWorkspaceGuidance);
  const problemStaticContext = params.problemStaticBrief
    ? trimToTokenBudget(params.problemStaticBrief, SECTION_TOKEN_BUDGETS.statement)
    : undefined;

  const dynamicMessages: AiMessage[] = [];

  // Recent conversation turns (up to 4 latest turns within history budget)
  if (params.history && params.history.length > 0) {
    const recent = params.history.slice(-4);
    let remainingHistoryTokens: number = SECTION_TOKEN_BUDGETS.history;
    const kept: AiMessage[] = [];
    for (let i = recent.length - 1; i >= 0; i--) {
      const turn = recent[i];
      const wrapped = wrapUntrustedBlock(`prior_${turn.role}_message`, turn.content, nonce);
      const cost = estimateTokens(wrapped);
      if (cost > remainingHistoryTokens) break;
      remainingHistoryTokens -= cost;
      kept.unshift({ role: 'user', content: wrapped });
    }
    dynamicMessages.push(...kept);
  }

  // Current authoritative turn: trusted ServerFacts + untrusted user/repo/log blocks
  const sections: string[] = [buildTrustedServerFactsBlock(params.facts)];

  if (params.userCode && params.userCode.trim()) {
    const trimmedCode = trimToTokenBudget(params.userCode, params.facts.interviewGrade ? 10_000 : SECTION_TOKEN_BUDGETS.code);
    sections.push(wrapUntrustedBlock('learner_code', trimmedCode, nonce));
  }

  if (params.logs && params.logs.trim()) {
    const distilled = distillLogs(params.logs, SECTION_TOKEN_BUDGETS.logs);
    sections.push(wrapUntrustedBlock('execution_logs', distilled, nonce));
  }

  if (params.repoSlices && params.repoSlices.trim()) {
    const trimmedRepo = trimToTokenBudget(params.repoSlices, params.facts.interviewGrade ? 15_000 : SECTION_TOKEN_BUDGETS.repo);
    sections.push(wrapUntrustedBlock('repo_files', trimmedRepo, nonce));
  }

  const trimmedAsk = trimToTokenBudget(params.userPrompt, SECTION_TOKEN_BUDGETS.userPrompt);
  sections.push(wrapUntrustedBlock('learner_question', trimmedAsk, nonce));

  dynamicMessages.push({
    role: 'user',
    content: sections.join('\n\n'),
  });

  const estimatedInputTokens =
    estimateTokens(systemStaticPrefix) +
    estimateTokens(problemStaticContext || '') +
    dynamicMessages.reduce((sum, m) => sum + estimateTokens(m.content), 0);

  return {
    nonce,
    systemStaticPrefix,
    problemStaticContext,
    dynamicMessages,
    estimatedInputTokens,
  };
}
