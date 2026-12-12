import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = dirname(dirname(fileURLToPath(import.meta.url)));
const cacheDir = process.env.UV_CACHE_DIR || join(tmpdir(), 'codewise-uv-cache');
const result = spawnSync(
  'uv',
  ['run', '--python', '3.12', 'scripts/verify_mastery_blueprints.py'],
  {
    cwd: backendDir,
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      UV_CACHE_DIR: cacheDir,
    },
    stdio: 'inherit',
    windowsHide: true,
  },
);

if (result.error) {
  console.error(`Could not start the mastery verifier through uv: ${result.error.message}`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
