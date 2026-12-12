import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import type { TailoredResume } from './mockInterviewApi';

const SECTION_NAMES = new Set([
  'PROFESSIONAL SUMMARY', 'SUMMARY', 'EXPERIENCE', 'PROFESSIONAL EXPERIENCE',
  'PROJECTS', 'SKILLS',
]);

export function extractContactHeader(rawText: string, candidateName: string): string {
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const sectionIndex = lines.findIndex((line) => /^(professional\s+)?(summary|profile|career\s+objective|experience|work\s+experience|employment|education|skills|technical\s+skills|projects|certifications|certificates|publications|awards)\b\s*:?[\s]*$/i.test(line));
  const header = lines
    .slice(0, sectionIndex > 0 ? sectionIndex : Math.min(lines.length, 8))
    .filter((line) => !/\[REDACTED_(?:EMAIL|PHONE|URL|PROFILE|HANDLE|PII)[^\]]*\]/i.test(line));
  const name = candidateName.trim().toLocaleLowerCase();
  return header.filter((line, index) => !(index === 0 && name && line.toLocaleLowerCase() === name)).join('\n');
}

export function buildTailoredResumeText(name: string, contact: string, resume: TailoredResume): string {
  const lines = [name.trim(), contact.trim()].filter(Boolean);
  const addSection = (title: string, values: string[]) => {
    const content = values.map((value) => value.trim()).filter(Boolean);
    if (content.length) lines.push('', title, ...content);
  };

  addSection('PROFESSIONAL SUMMARY', resume.summary ? [resume.summary] : []);
  addSection('EXPERIENCE', resume.experience.flatMap((item) => [
    `${item.title}${item.company ? ` — ${item.company}` : ''}${item.dates ? ` | ${item.dates}` : ''}`,
    ...item.bullets.map((bullet) => `• ${bullet}`),
  ]));
  addSection('PROJECTS', resume.projects.flatMap((item) => [
    `${item.name}${item.tech.length ? ` | ${item.tech.join(', ')}` : ''}`,
    ...item.bullets.map((bullet) => `• ${bullet}`),
  ]));
  addSection('SKILLS', resume.skills.length ? [resume.skills.join(' · ')] : []);
  return lines.join('\n').trim();
}

function classifyLine(line: string, index: number) {
  const normalized = line.trim().toLocaleUpperCase();
  if (index === 0) return 'name';
  if (SECTION_NAMES.has(normalized)) return 'section';
  if (line.trim().startsWith('•') || line.trim().startsWith('-')) return 'bullet';
  return 'body';
}

export async function createResumeDocx(text: string): Promise<Blob> {
  const paragraphs = text.split(/\r?\n/).map((line, index) => {
    const kind = classifyLine(line, index);
    if (!line.trim()) return new Paragraph({ text: '', spacing: { after: 80 } });
    const cleanLine = kind === 'bullet' ? line.trim().slice(1).trim() : line;
    const size = kind === 'name' ? 36 : kind === 'section' ? 24 : 21;
    return new Paragraph({
      children: [new TextRun({ text: cleanLine, bold: kind === 'name' || kind === 'section' || kind === 'body' && /^.{0,100}\s[—|]\s/.test(line), size, font: 'Arial' })],
      alignment: kind === 'name' ? AlignmentType.CENTER : undefined,
      bullet: kind === 'bullet' ? { level: 0 } : undefined,
      spacing: { before: kind === 'section' ? 180 : 0, after: kind === 'name' ? 100 : 80 },
    });
  });
  const document = new Document({ sections: [{ properties: {}, children: paragraphs }] });
  return Packer.toBlob(document);
}

export function createResumePdf(text: string): Blob {
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const margin = 52;
  const pageHeight = pdf.internal.pageSize.getHeight();
  const usableWidth = pdf.internal.pageSize.getWidth() - margin * 2;
  let y = 56;

  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) {
      y += 6;
      return;
    }
    const kind = classifyLine(line, index);
    if (kind === 'section') {
      y += 8;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
    } else if (kind === 'name') {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
    } else {
      pdf.setFont('helvetica', kind === 'body' && /^.{0,100}\s[—|]\s/.test(line) ? 'bold' : 'normal');
      pdf.setFontSize(kind === 'bullet' ? 10 : 10.5);
    }

    const cleanLine = kind === 'bullet' ? `• ${line.trim().slice(1).trim()}` : line;
    const wrapped = pdf.splitTextToSize(cleanLine, usableWidth - (kind === 'bullet' ? 12 : 0)) as string[];
    wrapped.forEach((segment) => {
      const lineHeight = kind === 'name' ? 22 : 14;
      if (y + lineHeight > pageHeight - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(segment, margin + (kind === 'bullet' ? 12 : 0), y, kind === 'name' ? { align: 'center' } : undefined);
      y += lineHeight;
    });
  });

  return pdf.output('blob');
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function resumeExportFileName(sourceFileName: string, extension: 'docx' | 'pdf'): string {
  const base = sourceFileName.replace(/\.[^.]+$/, '').trim() || 'resume';
  const safeBase = base.replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `${safeBase || 'resume'}-tailored.${extension}`;
}
