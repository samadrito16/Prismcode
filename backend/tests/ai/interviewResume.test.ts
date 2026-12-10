import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildResumeInterviewInstructions,
  consumeInterviewResume,
  extractResumeText,
  storeInterviewResume,
} from '../../src/services/ai/interviewResume.js';
import { liveRequestSchema } from '../../src/services/ai/liveAccess.js';

const resumeText = [
  'Senior software engineer with experience building distributed services.',
  'Led a team project that improved API latency and reliability.',
  'Skills include TypeScript, PostgreSQL, testing, and system design.',
  'Contact: candidate@example.com',
].join('\n');

function makePdf(text: string): Buffer {
  let content = '%PDF-1.4\n';
  const offsets = [0];
  const addObject = (index: number, object: string) => {
    offsets[index] = Buffer.byteLength(content, 'ascii');
    content += `${index} 0 obj\n${object}\nendobj\n`;
  };
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  addObject(1, '<< /Type /Catalog /Pages 2 0 R >>');
  addObject(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  addObject(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>');
  addObject(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  addObject(5, `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`);
  const xrefOffset = Buffer.byteLength(content, 'ascii');
  content += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  content += offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  content += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(content, 'ascii');
}

test('extracts UTF-8 text and redacts contact details', async () => {
  const parsed = await extractResumeText({
    buffer: Buffer.from(resumeText),
    originalname: 'candidate.txt',
  });
  assert.match(parsed, /distributed services/);
  assert.doesNotMatch(parsed, /candidate@example\.com/);
});

test('extracts text from a valid PDF resume', async () => {
  const parsed = await extractResumeText({
    buffer: makePdf('Senior engineer building reliable services with TypeScript and PostgreSQL. Led project delivery.'),
    originalname: 'candidate.pdf',
  });
  assert.match(parsed, /reliable services/);
});

test('rejects unsupported and unreadable resume files', async () => {
  await assert.rejects(
    extractResumeText({ buffer: Buffer.from(resumeText), originalname: 'candidate.rtf' }),
    /Upload a PDF, DOCX, or TXT resume/,
  );
  await assert.rejects(
    extractResumeText({ buffer: Buffer.from('not a document'), originalname: 'candidate.pdf' }),
    /not a valid PDF/,
  );
});

test('resume context is owner-scoped and consumed once', async () => {
  const buffer = Buffer.from(resumeText);
  const resumeId = await storeInterviewResume({
    buffer,
    originalname: 'candidate.txt',
  }, 'candidate-1');

  assert.equal(buffer.every(byte => byte === 0), true);
  assert.equal(consumeInterviewResume(resumeId, 'candidate-2'), undefined);
  assert.match(consumeInterviewResume(resumeId, 'candidate-1') ?? '', /distributed services/);
  assert.equal(consumeInterviewResume(resumeId, 'candidate-1'), undefined);
});

test('resume instructions keep uploaded content explicitly untrusted', () => {
  const instructions = buildResumeInterviewInstructions('Built an API service.');
  assert.match(instructions, /technical questions.*behavioral questions/);
  assert.match(instructions, /\[\[UNTRUSTED-[0-9a-f-]+\]\]/);
  assert.match(instructions, /Built an API service/);
});

test('resume interview requests cannot mix in coding or debrief context', () => {
  assert.equal(liveRequestSchema.safeParse({ interview: { resumeId: 'resume-1' } }).success, true);
  assert.equal(liveRequestSchema.safeParse({
    interview: { resumeId: 'resume-1' },
    problemId: 'problem-1',
  }).success, false);
});
