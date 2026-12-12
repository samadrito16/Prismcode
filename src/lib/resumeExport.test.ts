import { describe, expect, it } from 'vitest';
import {
  buildTailoredResumeText,
  createResumeDocx,
  createResumePdf,
  resumeExportFileName,
} from './resumeExport';

const resume = {
  summary: 'Builds reliable TypeScript services.',
  experience: [{ company: 'Acme', title: 'Engineer', dates: '2024', bullets: ['Built an API used by customers.'] }],
  projects: [],
  skills: ['TypeScript'],
  education: [],
  certifications: [],
};

describe('resume export', () => {
  it('formats the reviewed resume with its local contact block', () => {
    const text = buildTailoredResumeText('Candidate', 'candidate@example.com\n+1 555 010 2000', resume);
    expect(text).toContain('candidate@example.com');
    expect(text).toContain('+1 555 010 2000');
    expect(text).toContain('Built an API used by customers.');
  });

  it('creates DOCX and PDF blobs and safe download filenames', async () => {
    const text = buildTailoredResumeText('Candidate', 'candidate@example.com', resume);
    const [docx, pdf] = await Promise.all([createResumeDocx(text), Promise.resolve(createResumePdf(text))]);
    expect(docx.size).toBeGreaterThan(0);
    expect(docx.type).toContain('wordprocessingml.document');
    expect(pdf.size).toBeGreaterThan(0);
    expect(pdf.type).toBe('application/pdf');
    expect(resumeExportFileName('Adrita Resume.pdf', 'docx')).toBe('Adrita-Resume-tailored.docx');
    expect(resumeExportFileName('resume.pdf', 'pdf')).toBe('resume-tailored.pdf');
  });
});
