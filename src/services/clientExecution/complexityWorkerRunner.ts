import { restrictWorkerGlobals, runIsolatedWorker } from '../../lib/isolatedWorker';
import { generateScaleInputs, inferInputSchema } from '../../lib/stressTester/inputGenerator';
import type { Problem } from '../../types';
import { prepareTraceProgram } from './jsTraceRunner';

export async function countScalingSteps(problem: Problem, code: string, language: 'javascript' | 'typescript', functionNameHint: string) {
  const schema = inferInputSchema(problem);
  if (!schema) return [];
  const cases = generateScaleInputs(schema).map(item => ({ size: item.size, args: Object.values(item.args) }));
  if (!cases.length) return [];
  const program = await prepareTraceProgram({ code, language, functionNameHint, countOnly: true });
  const input = JSON.stringify(JSON.stringify(cases));
  const runner = `
    const send = self.postMessage.bind(self);
    (${restrictWorkerGlobals.toString()})();
    const fn = new (Object.getPrototypeOf(async function () {}).constructor)(
      ${JSON.stringify(program.runtimeName)}, ${JSON.stringify(program.rootName)}, ${JSON.stringify(program.argsName)},
      ${JSON.stringify('"use strict";\n' + program.code)}
    );
    const cases = JSON.parse(${input});
    const counts = [];
    console.log = console.info = console.warn = console.error = () => {};
    (async () => {
      for (const entry of cases) {
        let operations = 0;
        const step = () => { if (++operations > 3_000_000) throw new Error('Step budget reached.'); };
        const runtime = {
          enter() { return null; },
          leave() {},
          line() {},
          step,
          value(_frame, _line, _event, _read, value) { step(); return value; }
        };
        try {
          await fn(runtime, null, entry.args);
          if (operations > 0) counts.push({ size: entry.size, operations });
        } catch {
          break;
        }
      }
      send({ result: counts });
    })();
  `;
  return runIsolatedWorker<{ size: number; operations: number }[]>(runner, 'Local step measurement timed out.');
}
