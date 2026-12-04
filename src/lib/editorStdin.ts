import type { EditorLanguage } from '../pages/StandaloneEditor';

const readers: Record<EditorLanguage, RegExp> = {
  python: /(?:^|[^\w.])(?:input|raw_input)\s*\(|\bsys\s*\.\s*stdin\b|\b(?:stdin\s*\.\s*(?:read\w*|buffer)|fileinput\s*\.\s*input)\b/,
  javascript: /(?:^|[^\w.])(?:readline|readAll|prompt)\s*\(|\bstdin\b/,
  typescript: /(?:^|[^\w.])(?:readline|readAll|prompt)\s*\(|\bstdin\b/,
  c: /\b(?:scanf|vscanf|getchar|getchar_unlocked)\s*\(|\bstdin\b/,
  cpp: /\bcin\b\s*(?:>>|\.)|\b(?:scanf|scanf_s|getchar|getchar_unlocked)\s*\(|\bgetline\s*\(\s*(?:std\s*::\s*)?cin\b|\b(?:fgets|fgetc|fread|getc)\s*\([^;]*\bstdin\b/,
  java: /\bSystem\s*\.\s*in\b|\bSystem\s*\.\s*console\s*\(\s*\)\s*\.\s*read(?:Line|Password)\b/,
  rust: /\bstdin\s*\(\s*\)|\bproconio\s*::\s*input\s*!/,
  go: /\bfmt\s*\.\s*Scan(?:f|ln)?\s*\(|\bos\s*\.\s*Stdin\b/,
};

function withoutCommentsAndStrings(code: string, language: EditorLanguage): string {
  const nonCode = language === 'python'
    ? /#[^\r\n]*|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/g
    : /\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`/g;
  return code.replace(nonCode, (match) => match.replace(/[^\r\n]/g, ' '));
}

export function usesStandardInput(code: string, language: EditorLanguage): boolean {
  return readers[language].test(withoutCommentsAndStrings(code, language));
}

export function usesBulkStandardInput(code: string, language: EditorLanguage): boolean {
  const source = withoutCommentsAndStrings(code, language);
  if (language === 'python') {
    return /\bsys\s*\.\s*stdin\b|\bstdin\s*\.\s*(?:read\w*|buffer)\b|\bfileinput\s*\.\s*input\s*\(/.test(source);
  }
  return (language === 'javascript' || language === 'typescript') && /\bstdin\b|\breadAll\s*\(/.test(source);
}

export function reportsMissingInput(error: string): boolean {
  return /EOFError: EOF when reading a line|NoSuchElementException[\s\S]*\bScanner\.|(?:unexpected end of (?:file|input)|no input available)[^\r\n]*\bstdin\b/i.test(error);
}
