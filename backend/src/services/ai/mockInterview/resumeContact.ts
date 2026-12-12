import { maskSecretsAndPii } from '../gates.js';

const SECTION_HEADING = /^(professional\s+)?(summary|profile|career\s+objective|experience|work\s+experience|employment|education|skills|technical\s+skills|projects|certifications|certificates|publications|awards)\b\s*:?[\s]*$/i;

export function maskResumeContactDetails(rawText: string): string {
  return maskSecretsAndPii(rawText).maskedText
    .replace(/\b(?:https?:\/\/|www\.)[^\s|,;]+/gi, '[REDACTED_URL]')
    .replace(/\b(?:linkedin|github|gitlab|bitbucket|twitter|instagram|facebook|portfolio)\.(?:com|org|net|io|dev)(?:\/[^\s|,;]*)?/gi, '[REDACTED_PROFILE]')
    .replace(/(?<![\w.+-])@[A-Za-z0-9._-]+\b/g, '[REDACTED_HANDLE]');
}

/** Keep the source resume's header locally so exports retain contact details that are excluded from AI prompts. */
export function extractResumeContactBlock(rawText: string, candidateName = ''): string {
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const firstSection = lines.findIndex((line) => SECTION_HEADING.test(line));
  const headerLines = lines.slice(0, firstSection > 0 ? firstSection : Math.min(8, lines.length));
  const name = candidateName.trim().toLocaleLowerCase();
  return headerLines
    .filter((line) => /\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|(?:\+?\d[\d().\s-]{6,}\d)|\b(?:https?:\/\/|www\.|linkedin|github|gitlab|bitbucket|twitter|instagram|facebook|portfolio)\b|\b(?:street|road|rd\.|avenue|ave\.|postal|zip|pincode)\b|^\d{1,6}\s+[A-Za-z]/i.test(line) || /^[A-Za-z][A-Za-z .'-]{1,35},\s*[A-Za-z][A-Za-z .'-]{1,35}(?:,\s*[A-Za-z]{2,})?$/.test(line))
    .filter((line) => !/\[REDACTED_(?:EMAIL|PHONE|URL|PROFILE|HANDLE|PII)[^\]]*\]/i.test(line))
    .filter((line, index) => !(index === 0 && name && line.toLocaleLowerCase() === name))
    .join('\n');
}
