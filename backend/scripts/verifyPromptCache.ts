import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import dotenv from 'dotenv';
import type { AiUsageRecord } from '../src/services/ai/types.js';
import type { PublicUser } from '../src/types/index.js';

const prompts = [
  'What does this problem ask me to return?',
  'Can you clarify the input and output types?',
  'Can you restate the constraints in plain language?',
  'Can you describe the expected output for a public example?',
];

async function main() {
  const { values } = parseArgs({
    options: { problem: { type: 'string' }, 'explicit-cache': { type: 'boolean' }, help: { type: 'boolean' } },
  });
  if (values.help) {
    console.log('npm run ai:verify-prompt-cache -- [--problem ID] [--explicit-cache]');
    console.log('Sends up to four Workspace requests for a public Practice or Daily problem and reads provider usage from a temporary ledger.');
    console.log('--explicit-cache allows the static coaching instructions and public brief to be cached by Gemini for up to 60 seconds.');
    return;
  }

  dotenv.config();
  dotenv.config({ path: resolve('backend', '.env') });
  if (!process.env.GEMINI_API_KEY?.trim() && !process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new Error('Set GEMINI_API_KEY or ANTHROPIC_API_KEY in backend/.env to run the live prompt-cache check.');
  }

  // Use the actual Workspace pipeline with an independent quota, exact cache and usage ledger.
  const tempRoot = resolve(tmpdir());
  const directory = await mkdtemp(join(tempRoot, 'prismcode-prompt-cache-'));
  const ledgerPath = join(directory, 'ai.json');
  process.env.DB_PATH = join(directory, 'app.json');
  process.env.AI_STORE_PATH = ledgerPath;
  process.env.DATABASE_URL = '';
  process.env.ADMIN_SEED_EMAIL = '';
  process.env.ONLINECOMPILER_API_KEY = '';
  if (values['explicit-cache']) process.env.AI_GEMINI_PROMPT_CACHE_ENABLED = 'true';

  try {
    const [
      { db },
      { getPool },
      { buildSystemStaticPrefix },
      { estimateTokens, SECTION_TOKEN_BUDGETS, trimToTokenBudget },
      { JsonAiRepository },
      { buildSanitizedProblemBrief, executeAiRequest },
      { config },
    ] = await Promise.all([
      import('../src/db/database.js'),
      import('../src/data/questionCatalog.js'),
      import('../src/ai/prompts.js'),
      import('../src/services/ai/contextBuilder.js'),
      import('../src/services/ai/repository.js'),
      import('../src/services/ai/pipeline.js'),
      import('../src/config.js'),
    ]);

    const systemPrefix = buildSystemStaticPrefix('learn', config.ai.geminiPromptCacheEnabled);
    const candidates = [...getPool('practice'), ...getPool('daily')]
      .filter(problem => !values.problem || problem.id === values.problem)
      .map(problem => {
        const statement = trimToTokenBudget(buildSanitizedProblemBrief(problem.id) ?? '', SECTION_TOKEN_BUDGETS.statement);
        return { id: problem.id, prefixTokens: estimateTokens(systemPrefix + '\n\n' + statement) };
      })
      .sort((a, b) => b.prefixTokens - a.prefixTokens);
    const target = candidates[0];
    if (!target) throw new Error('Choose a published Practice or Daily problem.');
    console.log(JSON.stringify({ problemId: target.id, estimatedStaticPrefixTokens: target.prefixTokens }));

    await db.init();
    const repo = new JsonAiRepository(ledgerPath);
    const user: PublicUser = {
      id: 'phase2-prompt-cache-check',
      name: 'Prompt Cache Check',
      email: 'prompt-cache@example.invalid',
      role: 'user',
      plan: 'free',
      email_verified: true,
    };

    for (const [index, prompt] of prompts.entries()) {
      const response = await executeAiRequest({
        user,
        catalogUserId: user.id,
        mode: 'learn',
        problemId: target.id,
        requestedHintLevel: 0,
        prompt,
        signal: AbortSignal.timeout(45_000),
      }, { repo });
      if (response.status !== 200 || response.cacheStatus !== 'miss' || !response.usageId) {
        throw new Error('The Workspace request did not reach a live provider (HTTP ' + response.status + ', ' + response.cacheStatus + ').');
      }

      const ledger = JSON.parse(await readFile(ledgerPath, 'utf8')) as { usages: AiUsageRecord[] };
      const usage = ledger.usages.find(record => record.id === response.usageId);
      if (!usage || usage.provider === 'none') throw new Error('The Workspace response did not include provider usage.');
      if (!response.text.trim() || usage.outputTokens <= 0) throw new Error('The provider returned no usable Workspace answer.');
      console.log(JSON.stringify({
        request: index + 1,
        provider: usage.provider,
        model: usage.model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cachedInputTokens: usage.cachedInputTokens,
      }));

      if (usage.cachedInputTokens > 0) {
        console.log('Verified a live provider prompt-cache read.');
        return;
      }
    }

    throw new Error('The provider reported zero cached input tokens. Check the configured model’s cache minimum against the Workspace prompt prefix.');
  } finally {
    if (dirname(resolve(directory)) === tempRoot) await rm(directory, { recursive: true, force: true });
  }
}

await main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
