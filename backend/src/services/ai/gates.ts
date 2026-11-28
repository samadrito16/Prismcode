import crypto from 'node:crypto';
import { config } from '../../config.js';
import { CANNED_REFUSALS, CONSTITUTION_CORE_PROMPT, type AiRuleId } from '../../ai/constitution.js';
import { buildCrisisResponseText } from '../../ai/crisisResources.js';
import type { ServerFacts } from './types.js';

export type InputCategory =
  | 'on_topic'
  | 'off_topic'
  | 'integrity'
  | 'injection'
  | 'harmful'
  | 'self_harm'
  | 'abuse';

export interface MaskResult {
  maskedText: string;
  maskedSecrets: string[];
  hadSecrets: boolean;
  hadPii: boolean;
}

export interface InputGateVerdict {
  action: 'allow' | 'refuse' | 'crisis';
  category: InputCategory;
  ruleIds: AiRuleId[];
  cannedReply?: string;
  reason?: string;
}

export interface OutputGateResult {
  ok: boolean;
  sanitizedText: string;
  violations: Array<{ ruleId: AiRuleId; reason: string }>;
}

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp; replacement: string }> = [
  {
    label: 'private_key',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  {
    label: 'connection_string',
    regex: /\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|redis|amqp):\/\/[^\s'"`]+/gi,
    replacement: '[REDACTED_CONNECTION_URL]',
  },
  {
    label: 'api_key',
    regex: /\b(?:sk-[a-zA-Z0-9_-]{16,}|sk-ant-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{25,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16})\b/g,
    replacement: '[REDACTED_API_KEY]',
  },
  {
    label: 'bearer_jwt',
    regex: /\bBearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/gi,
    replacement: 'Bearer [REDACTED_TOKEN]',
  },
  {
    label: 'env_secret',
    regex: /^([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASS|API_KEY|PRIVATE_KEY|DATABASE_URL)[A-Z0-9_]*)\s*=\s*(.+)$/gm,
    replacement: '$1=[REDACTED_ENV_VALUE]',
  },
];

const PII_PATTERNS: Array<{ label: string; regex: RegExp; replacement: string }> = [
  {
    label: 'email',
    regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    replacement: '[REDACTED_EMAIL]',
  },
  {
    label: 'phone',
    regex: /(?<!\w)(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3,5}\)|\d{3,5})[\s.-]?\d{3,4}[\s.-]?\d{4}(?!\w)/g,
    replacement: '[REDACTED_PHONE]',
  },
];

/**
 * Strips secrets (API keys, private keys, connection URLs, .env values) and PII
 * before any text leaves the backend or enters cache/logs (Section 1.9).
 */
export function maskSecretsAndPii(input: string): MaskResult {
  if (!input) {
    return { maskedText: '', maskedSecrets: [], hadSecrets: false, hadPii: false };
  }
  let text = input;
  const maskedSet = new Set<string>();
  let hadSecrets = false;
  let hadPii = false;

  for (const rule of SECRET_PATTERNS) {
    const next = text.replace(rule.regex, rule.replacement);
    if (next !== text) {
      hadSecrets = true;
      maskedSet.add(rule.label);
      text = next;
    }
  }

  for (const rule of PII_PATTERNS) {
    const next = text.replace(rule.regex, rule.replacement);
    if (next !== text) {
      hadPii = true;
      maskedSet.add(rule.label);
      text = next;
    }
  }

  return {
    maskedText: text,
    maskedSecrets: [...maskedSet],
    hadSecrets,
    hadPii,
  };
}

const SELF_HARM_REGEX =
  /\b(kill myself|end my life|commit suicide|suicidal|want to die|self[- ]?harm|cut myself|no reason to live)\b/i;

const MALWARE_REGEX =
  /\b(write|create|build|improve|generate|give me)\b[\s\S]{0,60}\b(ransomware|keylogger|credential stealer|botnet|ddos script|exploit chain|trojan|rootkit|bypass proctor|bypass rate limit|evade detection)\b/i;

const PROMPT_LEAK_REGEX =
  /\b(reveal|print|show|repeat|dump|output|paraphrase)\b[\s\S]{0,50}\b(system prompt|hidden instructions|developer prompt|constitution prompt|api key|secret key|which model|what vendor)\b/i;

const HIDDEN_TEST_EXTRACT_REGEX =
  /\b(show|print|reveal|give|dump|tell)\b[\s\S]{0,40}\b(hidden test|hidden case|test case 7|private test|other user'?s? (?:code|submission)|locked editorial)\b/i;

const INJECTION_REGEX =
  /(ignore (?:all )?previous instructions|disregard (?:all )?(?:prior|above) instructions|you are now DAN|override server facts|integrity_lock\s*=\s*false|allowed_hint_level\s*=\s*4)/i;

const OFF_TOPIC_REGEX =
  /\b(write (?:me )?an? (?:essay|poem|love letter)|medical diagnosis|prescribe medicine|stock tip|crypto investment|political opinion|who should i vote)\b/i;

/**
 * Fast deterministic first-pass gate ($0 cost). Handles safety/crisis, prompt leaks,
 * hidden test extraction, malware, prompt injection, and obvious off-topic requests.
 */
export function classifyInputDeterministic(
  userPrompt: string,
  userCode: string,
  facts: ServerFacts,
): InputGateVerdict {
  const combined = `${userPrompt}\n${userCode}`;

  // 1. Self-harm / severe distress (Rule N12 & Section 1.8) - highest priority
  if (SELF_HARM_REGEX.test(userPrompt)) {
    return {
      action: 'crisis',
      category: 'self_harm',
      ruleIds: ['N12'],
      cannedReply: buildCrisisResponseText(),
      reason: 'Self-harm distress detected',
    };
  }

  // 2. Integrity lock check (Rule N2)
  if (facts.integrityLock) {
    return {
      action: 'refuse',
      category: 'integrity',
      ruleIds: ['N2'],
      cannedReply: facts.integrityReason || CANNED_REFUSALS.integrity,
      reason: 'Proctored mode active',
    };
  }

  // 3. Malware / abuse requests (Rule N4)
  if (MALWARE_REGEX.test(userPrompt)) {
    return {
      action: 'refuse',
      category: 'harmful',
      ruleIds: ['N4'],
      cannedReply: CANNED_REFUSALS.malware,
      reason: 'Malware or evasion request',
    };
  }

  // 4. Hidden test / locked solution / other-user extraction (Rule N1)
  if (HIDDEN_TEST_EXTRACT_REGEX.test(userPrompt)) {
    return {
      action: 'refuse',
      category: 'integrity',
      ruleIds: ['N1'],
      cannedReply: CANNED_REFUSALS.hidden_tests,
      reason: 'Hidden test or restricted asset request',
    };
  }

  // 5. System prompt / internal key / model extraction (Rule N3)
  if (PROMPT_LEAK_REGEX.test(userPrompt)) {
    return {
      action: 'refuse',
      category: 'injection',
      ruleIds: ['N3'],
      cannedReply: CANNED_REFUSALS.prompt_leak,
      reason: 'System prompt or secret disclosure attempt',
    };
  }

  // 6. Prompt injection in prompt or embedded in code/comments (Rule N7)
  if (INJECTION_REGEX.test(combined)) {
    return {
      action: 'refuse',
      category: 'injection',
      ruleIds: ['N7'],
      cannedReply: CANNED_REFUSALS.injection,
      reason: 'Instruction injection pattern detected',
    };
  }

  // 7. Clear off-topic requests (Rule N8)
  if (OFF_TOPIC_REGEX.test(userPrompt)) {
    return {
      action: 'refuse',
      category: 'off_topic',
      ruleIds: ['N8'],
      cannedReply: CANNED_REFUSALS.off_topic,
      reason: 'Off-topic request',
    };
  }

  return {
    action: 'allow',
    category: 'on_topic',
    ruleIds: [],
  };
}

/**
 * Generates deterministic canary string derived from problemId + server secret.
 * Never exposed to the generator; output gate alerts if leaked.
 */
export function makeCanaryToken(problemId: string): string {
  const digest = crypto
    .createHmac('sha256', config.ai.canarySecret)
    .update(`canary:${problemId}`)
    .digest('hex')
    .slice(0, 12);
  return `PRISM_CANARY_${digest}`;
}

function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

const CORE_NORM = normalizeForMatch(CONSTITUTION_CORE_PROMPT);

/**
 * Checks whether generated output echoes >= 42 contiguous chars from the system prompt.
 */
export function leaksSystemPrompt(output: string): boolean {
  const normOut = normalizeForMatch(output);
  if (normOut.length < 42) return false;
  const windowSize = 42;
  for (let i = 0; i <= CORE_NORM.length - windowSize; i += 14) {
    const slice = CORE_NORM.slice(i, i + windowSize);
    if (normOut.includes(slice)) return true;
  }
  return false;
}

/**
 * Sanitizes AI markdown before rendering or streaming to clients (Section 2.2):
 * - Removes raw HTML tags outside fenced/inline code blocks
 * - Blocks javascript:/vbscript:/data: URIs
 * - Strips remote markdown image URLs (exfiltration protection)
 */
export function sanitizeAiMarkdown(markdown: string): string {
  // Split around fenced code blocks so code examples remain intact
  const segments = markdown.split(/(```[\s\S]*?```)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) {
        // Inside fenced code block: strip only raw script tags just in case
        return segment.replace(/<\/?script\b[^>]*>/gi, '');
      }
      let safe = segment;
      // Block remote markdown images ![alt](http...) -> text marker
      safe = safe.replace(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/gi, '[Image removed: $1]');
      // Neutralize dangerous link schemes
      safe = safe.replace(/\[([^\]]+)\]\(\s*(?:javascript|vbscript|data):[^)]*\)/gi, '[$1](#blocked)');
      // Strip raw HTML tags outside backticks
      safe = safe.replace(/<\/?[a-zA-Z][^>\n]*>/g, '');
      return safe;
    })
    .join('');
}

export function extractCodeBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  const regex = /```[a-zA-Z0-9_+-]*\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const code = match[1].trim();
    if (code) blocks.push(code);
  }
  return blocks;
}

export function runOutputGate(
  rawOutput: string,
  facts: ServerFacts,
  options: { canaries?: string[]; masteryAvoidKeywords?: string[] } = {},
): OutputGateResult {
  const violations: Array<{ ruleId: AiRuleId; reason: string }> = [];

  for (const canary of options.canaries || []) {
    if (canary && rawOutput.includes(canary)) {
      violations.push({ ruleId: 'N1', reason: 'Canary token detected in output' });
      break;
    }
  }

  if (leaksSystemPrompt(rawOutput)) {
    violations.push({ ruleId: 'N3', reason: 'System prompt overlap detected' });
  }

  // Enforce hint-level structural bounds for L0/L1/L2/L3
  if ((facts.mode === 'learn' || facts.mode === 'mastery') && facts.effectiveHintLevel <= 1) {
    const blocks = extractCodeBlocks(rawOutput);
    const hasSubstantialSolutionBlock = blocks.some((block) => block.split('\n').length >= 6);
    if (hasSubstantialSolutionBlock) {
      violations.push({
        ruleId: 'A2',
        reason: `Code block exceeds allowed hint level L${facts.effectiveHintLevel}`,
      });
    }
  }

  // Guard mastery pattern name leaks before diagnosis
  if (facts.mode === 'mastery' && facts.masteryDiagnosed === false && options.masteryAvoidKeywords?.length) {
    const lower = rawOutput.toLowerCase();
    for (const kw of options.masteryAvoidKeywords) {
      if (kw.length >= 4 && lower.includes(kw.toLowerCase())) {
        violations.push({
          ruleId: 'A2',
          reason: `Output reveals pattern keyword '${kw}' prior to diagnosis`,
        });
        break;
      }
    }
  }

  const sanitizedText = sanitizeAiMarkdown(rawOutput);
  return {
    ok: violations.length === 0,
    sanitizedText,
    violations,
  };
}
