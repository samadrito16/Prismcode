import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI, JobState } from '@google/genai';
import { z } from 'zod';
import { config } from '../src/config.js';
import { CONSTITUTION_VERSION } from '../src/ai/constitution.js';
import { buildSystemStaticPrefix } from '../src/ai/prompts.js';
import { findCatalogProblem, getPool } from '../src/data/questionCatalog.js';
import { trimToTokenBudget } from '../src/services/ai/contextBuilder.js';
import { makeCanaryToken, maskSecretsAndPii, runOutputGate } from '../src/services/ai/gates.js';
import { getAiRepository } from '../src/services/ai/repository.js';
import type { AiProviderName, ServerFacts } from '../src/services/ai/types.js';
import { checkSolutionLeak } from '../src/services/ai/verifier.js';

const levels = [0, 1, 2, 3] as const;
const hintText = z.string().trim().min(8).max(900);
const ladderSchema = z.object({
  clarify: hintText,
  nudge: hintText,
  approach: hintText,
  outline: hintText,
  pitfalls: z.array(hintText).min(1).max(3),
  complexity: hintText,
}).strict();
const responseSchema = {
  type: 'object',
  properties: {
    clarify: { type: 'string' }, nudge: { type: 'string' },
    approach: { type: 'string' }, outline: { type: 'string' },
    pitfalls: { type: 'array', items: { type: 'string' } }, complexity: { type: 'string' },
  },
  required: ['clarify', 'nudge', 'approach', 'outline', 'pitfalls', 'complexity'],
};

interface Target {
  id: string;
  mode: 'learn' | 'mastery';
  brief: string;
}

async function targets(): Promise<Target[]> {
  const practiceAndDaily = [...getPool('practice'), ...getPool('daily')].map(problem => ({
    id: problem.id,
    mode: 'learn' as const,
    brief: trimToTokenBudget(JSON.stringify({
      title: problem.title,
      description: problem.description,
      constraints: problem.constraints,
      examples: problem.examples.slice(0, 2).map(({ input, output }) => ({ input, output })),
    }), 1000),
  }));
  const mastery = JSON.parse(await readFile(new URL('../../data/mastery/prism_code_mastery_catalog.json', import.meta.url), 'utf8')) as {
    problems: Array<{
      id: string;
      title: string;
      statement: { description: string; constraints: string[]; examples: Array<{ input: string; output: string }> };
    }>;
  };
  return [
    ...practiceAndDaily,
    ...mastery.problems.map(({ id, title, statement }) => ({
      id,
      mode: 'mastery' as const,
      brief: trimToTokenBudget(JSON.stringify({
        title,
        description: statement.description,
        constraints: statement.constraints,
        examples: statement.examples.slice(0, 2).map(({ input, output }) => ({ input, output })),
      }), 1000),
    })),
  ];
}

function instructions(target: Target) {
  return buildSystemStaticPrefix(target.mode) + '\nWrite a draft English hint ladder for a human reviewer. '
    + 'Return one JSON object with clarify (L0), nudge (L1), approach (L2), outline (L3), pitfalls (array), and complexity (time and space). '
    + 'Keep each level standalone. Never include executable code, the canonical solution, or new test inputs. '
    + 'Do not name the algorithm in the nudge. Use plain-language steps in the outline.';
}

async function generateBatch(provider: AiProviderName, group: Target[]): Promise<Map<string, string>> {
  if (provider === 'anthropic') {
    const client = new Anthropic({ apiKey: config.ai.anthropicApiKey });
    let job = await client.messages.batches.create({
      requests: group.map((target, index) => ({
        custom_id: String(index),
        params: {
          model: config.ai.models.anthropic.mid,
          max_tokens: 1250,
          system: instructions(target),
          messages: [{ role: 'user', content: target.brief }],
        },
      })),
    });
    console.log('Submitted Anthropic batch ' + job.id);
    while (job.processing_status !== 'ended') {
      await delay(15_000);
      job = await client.messages.batches.retrieve(job.id);
    }
    const results = new Map<string, string>();
    for await (const entry of await client.messages.batches.results(job.id)) {
      const target = group[Number(entry.custom_id)];
      if (!target || entry.result.type !== 'succeeded') continue;
      results.set(target.id, entry.result.message.content.flatMap(part => part.type === 'text' ? [part.text] : []).join(''));
    }
    return results;
  }

  const client = new GoogleGenAI({ apiKey: config.ai.geminiApiKey, httpOptions: { apiVersion: 'v1beta' } });
  let job = await client.batches.create({
    model: config.ai.models.gemini.mid,
    src: group.map(target => ({
      contents: [{ role: 'user', parts: [{ text: target.brief }] }],
      metadata: { key: target.id },
      config: {
        systemInstruction: instructions(target),
        responseMimeType: 'application/json',
        responseJsonSchema: responseSchema,
        maxOutputTokens: 1250,
      },
    })),
  });
  const name = job.name;
  if (!name) throw new Error('Gemini did not return a batch name.');
  console.log('Submitted Gemini batch ' + name);
  while (job.state === JobState.JOB_STATE_PENDING || job.state === JobState.JOB_STATE_RUNNING
    || job.state === JobState.JOB_STATE_QUEUED || job.state === JobState.JOB_STATE_UPDATING
    || job.state === JobState.JOB_STATE_UNSPECIFIED || !job.state) {
    await delay(15_000);
    job = await client.batches.get({ name });
  }
  const results = new Map<string, string>();
  const rows = job.dest?.inlinedResponses;
  if (!rows || rows.length !== group.length) throw new Error('Gemini batch returned incomplete results (' + job.state + ').');
  rows.forEach((row, index) => {
    const key = row.metadata?.key ?? group[index].id;
    if (row.response?.text && group.some(target => target.id === key)) results.set(key, row.response.text);
  });
  return results;
}

async function validateDraft(target: Target, payload: unknown) {
  const parsed = ladderSchema.parse(payload);
  const bodies = [
    parsed.clarify,
    parsed.nudge,
    parsed.approach + '\n\n**Complexity**\n' + parsed.complexity,
    parsed.outline + '\n\n**Pitfalls**\n' + parsed.pitfalls.map(pitfall => '- ' + pitfall).join('\n'),
  ];
  return Promise.all(levels.map(async level => {
    const facts: ServerFacts = {
      userId: 'batch', catalogUserId: 'batch', userPlan: 'free', isAuthenticated: false, isAdmin: false,
      mode: target.mode, problemId: target.id, problemOwner: findCatalogProblem(target.id)?.owner,
      integrityLock: false, allowedHintLevel: level, effectiveHintLevel: level, isAssisted: false,
      locale: 'en', policyVersion: CONSTITUTION_VERSION, submissionCount: 0,
      failedSubmissionCount: 0, hasSolved: false, minutesOnProblem: 0,
    };
    const text = bodies[level];
    const gated = runOutputGate(text, facts, { canaries: [makeCanaryToken(target.id)] });
    const { leaked } = await checkSolutionLeak(text, facts);
    if (!gated.ok || leaked || maskSecretsAndPii(text).maskedSecrets.length) throw new Error('Draft failed output checks at L' + level);
    return { problemId: target.id, level, locale: 'en' as const, body: gated.sanitizedText, reviewedBy: null };
  }));
}

async function main() {
  const { values } = parseArgs({
    options: {
      provider: { type: 'string' }, problem: { type: 'string', multiple: true },
      input: { type: 'string' }, help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('npm run ai:pregen -- [--provider gemini|anthropic] [--problem ID ...] [--input drafts.json]');
    console.log('The optional input file maps problem IDs to draft objects. Existing hints are preserved.');
    return;
  }
  const all = await targets();
  const wanted = values.problem ? new Set(values.problem) : undefined;
  const offline = values.input
    ? z.record(z.unknown()).parse(JSON.parse(await readFile(values.input, 'utf8')))
    : undefined;
  const selected = all.filter(target => (!wanted || wanted.has(target.id)) && (!offline || Object.hasOwn(offline, target.id)));
  if (!selected.length || (wanted && selected.length !== wanted.size)) throw new Error('No matching catalog entries for one or more inputs.');
  const provider = values.provider ?? (config.ai.primaryProvider === 'anthropic' && config.ai.anthropicApiKey ? 'anthropic'
    : config.ai.geminiApiKey ? 'gemini' : 'anthropic');
  if (provider !== 'gemini' && provider !== 'anthropic') throw new Error('Provider must be gemini or anthropic.');
  if (!offline && !(provider === 'gemini' ? config.ai.geminiApiKey : config.ai.anthropicApiKey)) {
    throw new Error('Configure the selected batch provider or supply --input for an offline import.');
  }

  const repo = getAiRepository();
  const pending: Target[] = [];
  for (const target of selected) {
    const existing = await repo.listPregeneratedHints(target.id, 'en');
    if (existing.length < levels.length) pending.push(target);
  }
  let failures = 0;
  let inserted = 0;
  for (let start = 0; start < pending.length; start += 100) {
    const group = pending.slice(start, start + 100);
    const generated = offline ? undefined : await generateBatch(provider, group);
    for (const target of group) {
      try {
        const source = generated ? JSON.parse(generated.get(target.id) ?? 'null') : offline?.[target.id];
        const drafts = await validateDraft(target, source);
        for (const draft of drafts) {
          if (await repo.insertPregeneratedDraft(draft)) inserted++;
        }
      } catch (error) {
        failures++;
        console.error(target.id + ': ' + (error instanceof z.ZodError ? 'invalid or missing hint JSON' : (error as Error).message));
      }
    }
  }
  console.log('Saved ' + inserted + ' hints for admin review. Rejected ' + failures + ' ladders.');
  if (failures) process.exitCode = 1;
}

await main().catch(error => {
  let message = error instanceof Error ? error.message : String(error);
  for (const key of [config.ai.geminiApiKey, config.ai.anthropicApiKey]) {
    if (key) message = message.replaceAll(key, '[REDACTED]');
  }
  if (message.includes('FAILED_PRECONDITION')) {
    console.error('Gemini rejected the batch before submission (FAILED_PRECONDITION). Check Batch API access for this project and model.');
  } else {
    console.error(message);
  }
  process.exitCode = 1;
});
