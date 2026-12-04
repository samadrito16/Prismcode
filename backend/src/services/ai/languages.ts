import type { AiLocale } from './types.js';

export const languageNames: Record<AiLocale, string> = { en: 'English', bn: 'Bengali', hi: 'Hindi' };

const romanized = {
  bn: new Set('ami amar amake tumi apni tomar apnar kivabe kibhabe kemon keno kothay konta eta eita oita ekta ki bhabe hoy hobe kore korbo korun bolo bolun bujhiye bojhao bujhte chai ache achhe korchi korte shikhbo bangla banglay banglai din somossa somadhan pabo'.split(' ')),
  hi: new Set('main mai mein mujhe mera meri mere tum aap apka aapka kaise kaisa kaisi kyun kyon kya kahan kaha yeh woh hai hain hoon hu hota hoti hoga karo karna karke karun batao bataye samjhao samjhaiye samjha chahiye dijiye hindi hindee wala wali tarika apna milega milegi'.split(' ')),
};
const english = new Set('the is are was will would could should can you your please how why where when which what use with from about and this that does do for my me it'.split(' '));
const englishRequests = new Set('explain show describe compare summarize define translate find tell implement help'.split(' '));

export function detectLocale(input: string): AiLocale | undefined {
  const prose = input.normalize('NFKC').toLowerCase().replace(/\x60\x60\x60[\s\S]*?\x60\x60\x60|\x60[^\x60]*\x60|https?:\/\/\S+/g, ' ');
  const words = prose.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  const scores = { en: 0, bn: 0, hi: 0 };
  for (const word of words) {
    if (/\p{Script=Bengali}/u.test(word)) scores.bn += 3;
    else if (/\p{Script=Devanagari}/u.test(word)) scores.hi += 3;
    else if (romanized.bn.has(word)) scores.bn++;
    else if (romanized.hi.has(word)) scores.hi++;
    else if (englishRequests.has(word)) scores.en += 2;
    else if (english.has(word)) scores.en++;
  }
  const ranked = (Object.keys(scores) as AiLocale[]).sort((a, b) => scores[b] - scores[a]);
  const [first, second] = ranked;
  return scores[first] >= 2 && scores[first] > scores[second] ? first : undefined;
}

export function resolveLocale(prompt: string, history?: Array<{ role: string; content: string }>): AiLocale {
  return detectLocale(prompt) ?? history?.slice().reverse()
    .filter(turn => turn.role === 'user').map(turn => detectLocale(turn.content)).find(Boolean) ?? 'en';
}
