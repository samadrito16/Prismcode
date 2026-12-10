import type { ParsedResume } from './schemas.js';

const SOCIAL_DOMAINS = [
  'linkedin\\.com',
  'github\\.com',
  'gitlab\\.com',
  'bitbucket\\.org',
  'twitter\\.com',
  'x\\.com',
  'instagram\\.com',
  'facebook\\.com',
  'fb\\.com',
  'youtube\\.com',
  'youtu\\.be',
  'tiktok\\.com',
  'threads\\.net',
  'mastodon\\.social',
  'bsky\\.app',
  'reddit\\.com',
  'medium\\.com',
  'dev\\.to',
  'hashnode\\.dev',
  'substack\\.com',
  'kaggle\\.com',
  'leetcode\\.com',
  'codeforces\\.com',
  'codechef\\.com',
  'hackerrank\\.com',
  'atcoder\\.jp',
  'stackoverflow\\.com',
  'behance\\.net',
  'dribbble\\.com',
  't\\.me',
  'telegram\\.me',
  'wa\\.me',
  'discord\\.gg',
  'discord\\.com',
  'linktr\\.ee',
  'snapchat\\.com',
  'pinterest\\.com',
].join('|');

const REDACTED_TOKEN_RE =
  /\[REDACTED_(?:EMAIL|PHONE|CREDENTIAL|API_KEY|PRIVATE_KEY|CONNECTION_URL|TOKEN|ENV_VALUE)\]/gi;
const EMAIL_RE = /(?:mailto:)?\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const SOCIAL_URL_RE = new RegExp(
  `(?:https?:\\/\\/)?(?:www\\.)?(?:${SOCIAL_DOMAINS})(?:\\/[^\\s,;)\\]]*)?`,
  'gi',
);
const LABELED_CONTACT_RE =
  /\b(?:e-?mail|phone|mobile|cell|tel|telephone|whatsapp|telegram|linkedin|github|gitlab|twitter|instagram|facebook|discord|snapchat|tiktok)\s*:\s*[^\n|;]+/gi;
const INTL_PHONE_RE =
  /(?:tel:\s*)?(?<!\w)\+\d{1,3}(?:[\s.-]*\(?\d{2,5}\)?){2,4}(?!\w)/gi;
const GROUPED_PHONE_RE =
  /(?:tel:\s*)?(?<!\w)(?:\(\d{3,5}\)[\s.-]*\d{3,5}[\s.-]*\d{3,5}|\d{3,5}[\s.-]\d{3,5}[\s.-]\d{3,5})(?!\w)/gi;
const FIVE_BY_FIVE_PHONE_RE = /(?<!\w)\d{5}[\s.-]\d{5}(?!\w)/g;
const BARE_PHONE_RE = /(?<!\w)(?<![.,])\d{10,13}(?![.,])(?!\w)/g;
const SOCIAL_HANDLE_RE = /(?:^|\s)@[A-Za-z0-9_][A-Za-z0-9_.-]{1,29}(?=$|[\s,;|)])/g;

function digitCount(value: string): number {
  let count = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 48 && code <= 57) count += 1;
  }
  return count;
}

function cleanSeparators(value: string): string {
  return value
    .replace(/\s*\|\s*(?:\|\s*)+/g, ' | ')
    .replace(/^[\s|•·,;:-]+|[\s|•·,;:-]+$/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Strips personal contact details (emails, phone numbers, social media URLs/handles,
 * and redaction placeholders) from parsed resume strings while preserving technical
 * terms, metrics, and dates.
 */
export function stripPersonalContactAndSocials(input: string, options?: { stripAtHandles?: boolean }): string {
  if (!input) return '';
  let text = input
    .replace(REDACTED_TOKEN_RE, ' ')
    .replace(EMAIL_RE, ' ')
    .replace(SOCIAL_URL_RE, ' ')
    .replace(LABELED_CONTACT_RE, ' ')
    .replace(INTL_PHONE_RE, (match) => {
      const digits = digitCount(match);
      return digits >= 7 && digits <= 15 ? ' ' : match;
    })
    .replace(GROUPED_PHONE_RE, (match) => {
      const digits = digitCount(match);
      return digits >= 10 && digits <= 15 ? ' ' : match;
    })
    .replace(FIVE_BY_FIVE_PHONE_RE, ' ')
    .replace(BARE_PHONE_RE, ' ');

  if (options?.stripAtHandles) {
    text = text.replace(SOCIAL_HANDLE_RE, ' ');
  }

  return cleanSeparators(text);
}

/**
 * Returns a sanitized ParsedResume guaranteed to omit `contact` and any
 * residual phone numbers, email addresses, or social media accounts.
 */
export function sanitizeParsedResume(parsed: ParsedResume): ParsedResume {
  const cleanedName = stripPersonalContactAndSocials(parsed.name, { stripAtHandles: true }) || 'Candidate';
  const cleanedSummary = parsed.summary
    ? stripPersonalContactAndSocials(parsed.summary, { stripAtHandles: true }) || null
    : null;

  return {
    name: cleanedName,
    summary: cleanedSummary,
    education: parsed.education
      .map((edu) => ({
        institution: stripPersonalContactAndSocials(edu.institution),
        degree: stripPersonalContactAndSocials(edu.degree),
        years: stripPersonalContactAndSocials(edu.years),
        grade: stripPersonalContactAndSocials(edu.grade),
      }))
      .filter((edu) => Boolean(edu.institution || edu.degree || edu.years || edu.grade)),
    experience: parsed.experience
      .map((exp) => ({
        company: stripPersonalContactAndSocials(exp.company),
        title: stripPersonalContactAndSocials(exp.title),
        dates: stripPersonalContactAndSocials(exp.dates),
        bullets: exp.bullets
          .map((b) => stripPersonalContactAndSocials(b))
          .filter(Boolean),
      }))
      .filter((exp) => Boolean(exp.company || exp.title || exp.bullets.length > 0)),
    projects: parsed.projects
      .map((proj) => ({
        name: stripPersonalContactAndSocials(proj.name),
        tech: proj.tech
          .map((t) => stripPersonalContactAndSocials(t))
          .filter(Boolean),
        bullets: proj.bullets
          .map((b) => stripPersonalContactAndSocials(b))
          .filter(Boolean),
      }))
      .filter((proj) => Boolean(proj.name || proj.bullets.length > 0 || proj.tech.length > 0)),
    skills: parsed.skills
      .map((s) => stripPersonalContactAndSocials(s))
      .filter(Boolean),
    certifications: parsed.certifications
      .map((c) => stripPersonalContactAndSocials(c))
      .filter(Boolean),
  };
}
