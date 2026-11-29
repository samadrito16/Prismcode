import { z } from 'zod';
import { maskSecretsAndPii } from './gates.js';
import { tokenSimilarity } from './verifier.js';
import type { StudioChallenge } from './catalogLoader.js';

export const studioFileSchema = z.object({
  path: z.string().min(1).max(140),
  content: z.string().max(24_576),
}).strict();

export type StudioFile = z.infer<typeof studioFileSchema>;

const studioEditSchema = z.object({
  path: studioFileSchema.shape.path,
  oldText: z.string().min(1).max(1800),
  newText: z.string().max(1800),
}).strict();

export type StudioEdit = z.infer<typeof studioEditSchema>;

const studioAnswerSchema = z.object({
  explanation: z.string().trim().min(1).max(1800),
  edits: z.array(studioEditSchema).max(3),
}).strict();

export const STUDIO_ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    explanation: { type: 'string' },
    edits: {
      type: 'array',
      items: {
        type: 'object',
        properties: { path: { type: 'string' }, oldText: { type: 'string' }, newText: { type: 'string' } },
        required: ['path', 'oldText', 'newText'],
      },
    },
  },
  required: ['explanation', 'edits'],
};

export function parseStudioAnswer(text: string) {
  try {
    const result = studioAnswerSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

type RepositoryStudio = Exclude<StudioChallenge, { owner: 'mastery' }>;

export function getStudioWorkspace(studio: RepositoryStudio, submitted: StudioFile[]): StudioFile[] | null {
  const indexed = new Map(studio.entry.files.map(file => [file.path, file]));
  const loaded = new Map(submitted.map(file => [file.path, file]));
  if (loaded.size !== submitted.length || submitted.some(file => !indexed.has(file.path))) return null;
  if (submitted.reduce((total, file) => total + file.content.length, 0) > 48_000) return null;
  if (studio.owner === 'review') {
    return studio.entry.files.map(file => loaded.get(file.path) ?? { path: file.path, content: file.starter });
  }
  return submitted;
}

export function buildStudioFileContext(studio: RepositoryStudio, files: StudioFile[]): string {
  const references = studio.owner === 'review' ? studio.entry.suite.references : studio.entry.references;
  const editable = new Set(studio.entry.files.filter(file =>
    !isProtectedPath(file.path, 'readOnly' in file && file.readOnly)).map(file => file.path));
  return files.map(file => {
    if (!editable.has(file.path)) return 'Protected file: ' + file.path;
    const knownReference = references.find(reference => reference.path === file.path);
    const isReference = knownReference?.content.trim() === file.content.trim();
    return 'File: ' + file.path + '\n' + (isReference ? '[reference implementation omitted]' : file.content);
  }).join('\n\n');
}

function isProtectedPath(path: string, readOnly: boolean): boolean {
  return readOnly || /(?:^|[/._-])(?:tests?|specs?|harness|fixtures?|__tests__|ci|lock)(?:[/._-]|$)/i.test(path)
    || /(?:^|\/)\.|(?:^|\/)(?:package\.json|.*lockfile.*|.*\.ya?ml)$/i.test(path);
}

const HARNESS_CHANGES = /\b(?:xfail|skipif|skiptest|skiptests|disabletests|monkeypatch|mockimplementation|PRISM_REVIEW|REVIEW_TEST_RESULTS)\b|\b(?:test|describe|it)\s*\.\s*(?:only|skip)\b/i;

export function applyStudioEdits(
  studio: RepositoryStudio,
  workspace: StudioFile[],
  edits: StudioEdit[],
): StudioFile[] | null {
  const editable = new Map(studio.entry.files.map(file => [file.path, !isProtectedPath(file.path, 'readOnly' in file && file.readOnly)]));
  const byPath = new Map(workspace.map(file => [file.path, file.content]));
  const references = studio.owner === 'review' ? studio.entry.suite.references : studio.entry.references;
  const changed = new Set<string>();
  for (const edit of edits) {
    if (!editable.get(edit.path) || changed.has(edit.path) || HARNESS_CHANGES.test(edit.newText)
      || maskSecretsAndPii(edit.newText).maskedSecrets.length) return null;
    const original = byPath.get(edit.path);
    if (original === undefined || !edit.oldText.trim() || edit.oldText === edit.newText) return null;
    const at = original.indexOf(edit.oldText);
    const changedLines = Math.max(edit.oldText.split('\n').length, edit.newText.split('\n').length);
    if (at < 0 || original.indexOf(edit.oldText, at + 1) >= 0 || changedLines > 10) return null;
    if (studio.owner === 'role_specific' && edit.oldText.trim() === original.trim()
      && references.some(reference => reference.path === edit.path
        && (reference.content.trim() === edit.newText.trim() || tokenSimilarity(reference.content, edit.newText) >= 0.84))) return null;
    byPath.set(edit.path, original.slice(0, at) + edit.newText + original.slice(at + edit.oldText.length));
    changed.add(edit.path);
  }
  return workspace.map(file => ({ path: file.path, content: byPath.get(file.path)! }));
}
