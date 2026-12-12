import { readFile } from 'node:fs/promises';
import { summarizeInterviewFeedback } from '../src/services/ai/mockInterview/feedbackQuality.js';

const storePath = process.argv[2] ?? process.env.MOCK_INTERVIEW_STORE_PATH;

try {
  if (!storePath) throw new Error('A store path is required.');
  const store = JSON.parse(await readFile(storePath, 'utf8'));
  if (!Array.isArray(store?.reports)) throw new Error('Missing reports.');
  console.log(JSON.stringify(summarizeInterviewFeedback(store.reports), null, 2));
} catch {
  console.error('Could not summarize interview feedback. Supply a readable interview store path or set MOCK_INTERVIEW_STORE_PATH.');
  process.exitCode = 1;
}
