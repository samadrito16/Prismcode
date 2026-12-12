import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyEditorRewrites, scoreEditorProgram } from './editorEvaluation.js';
import { editorCompletions, editorEdits } from './editorGoldenSet.js';

async function main() {
  const directory = await mkdtemp(join(tmpdir(), 'codewise-editor-eval-'));
  try {
    Object.assign(process.env, {
      DATABASE_URL: '', DIRECT_DATABASE_URL: '', ADMIN_SEED_EMAIL: '', ADMIN_SEED_PASSWORD: '',
      ALLOW_UNSAFE_LOCAL_EXECUTION: 'false',
      DB_PATH: join(directory, 'db.json'), AI_STORE_PATH: join(directory, 'ai.json'),
    });
    const referenceOnly = process.argv.includes('--reference');
    const { config } = await import('../../src/config.js');
    const { defaultModelRouter } = await import('../../src/services/ai/providers/router.js');
    if (!config.onlineCompilerApiKey) throw new Error('Set ONLINECOMPILER_API_KEY to run the isolated editor benchmark.');
    if (!referenceOnly && (!config.ai.enabled || !defaultModelRouter.hasAnyConfiguredProvider())) {
      throw new Error('Enable AI and configure a model provider to run the live editor benchmark.');
    }
    const { db } = await import('../../src/db/database.js');
    const { executeCode } = await import('../../src/services/execution/engine.js');
    const { getCompilerId } = await import('../../src/services/languageRegistry.js');
    const { editorAgentRequestSchema, executeEditorAgent } = await import('../../src/services/ai/editorAgent.js');
    const { autocompleteRequestSchema, executeAutocompleteRequest } = await import('../../src/services/ai/autocomplete.js');
    await db.init();
    const learner = db.toPublicUser(await db.createUser({
      id: 'editor-eval', name: 'Synthetic Editor Learner', email: 'editor-eval@example.invalid', passwordHash: 'unused',
      role: 'user', plan: 'premium', isActive: true, emailVerified: true,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }));
    const results = [];
    for (const item of [...editorEdits, ...editorCompletions]) {
      const feature = 'prompt' in item ? 'edit' : 'completion';
      let stage = 'generation';
      try {
        const identity = { user: learner, catalogUserId: learner.id, signal: AbortSignal.timeout(90_000) };
        let code: string;
        let correctAction = true;
        if ('prompt' in item) {
          if (referenceOnly) {
            code = item.reference;
          } else {
            const reply = await executeEditorAgent(editorAgentRequestSchema.parse(item), {
              ...identity, onDelta() {}, onAction() {},
            });
            const action = reply.actions[0];
            if (action?.type !== 'rewrite') {
              results.push({ id: item.id, feature, language: item.language, status: 'no-edit' });
              continue;
            }
            correctAction = Boolean(action.autoRun) === item.autoRun
              && (!item.autoRun || action.stdin?.trim() === item.checks[0].stdin.trim());
            code = applyEditorRewrites(item.code, action.edits);
          }
        } else {
          const completion = referenceOnly ? item.reference : (await executeAutocompleteRequest({
            ...autocompleteRequestSchema.parse(item), ...identity,
          })).completion;
          if (!completion.trim()) {
            results.push({ id: item.id, feature, language: item.language, status: 'no-completion' });
            continue;
          }
          code = item.prefix + completion + item.suffix;
        }
        stage = 'execution';
        const checks = await scoreEditorProgram(code, item.checks, (program, stdin) =>
          executeCode(item.language, getCompilerId(item.language), program, stdin, true));
        const status = !correctAction ? 'incorrect-run-action' : checks.every(check => check === 'passed') ? 'passed' : 'failed';
        results.push({ id: item.id, feature, language: item.language, status, checks });
      } catch {
        results.push({ id: item.id, feature, language: item.language, status: `${stage}-unavailable` });
      }
    }
    const passed = results.filter(result => result.status === 'passed').length;
    console.log(JSON.stringify({ mode: referenceOnly ? 'reference' : 'live', passed, total: results.length, results }, null, 2));
    if (passed !== results.length) process.exitCode = 1;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Editor evaluation failed.');
  process.exitCode = 1;
});
