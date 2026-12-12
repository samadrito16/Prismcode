import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function readStore<T extends object>(
  file: string,
  arrays: readonly (keyof T)[],
  maps: readonly (keyof T)[] = [],
): Promise<Partial<T> | undefined> {
  let raw: string;
  try {
    raw = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const value = JSON.parse(raw);
  const isRecord = (entry: unknown) => entry !== null && typeof entry === 'object' && !Array.isArray(entry);
  if (!isRecord(value)
    || arrays.some(key => key in value && !Array.isArray(value[key]))
    || maps.some(key => key in value && !isRecord(value[key]))) {
    throw new Error('Invalid JSON store structure.');
  }
  return value as Partial<T>;
}

export async function writeStore(file: string, data: object) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600, flag: 'wx', flush: true });
    await rename(temp, file);
  } finally {
    await unlink(temp).catch(() => undefined);
  }
}
