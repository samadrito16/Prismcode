import type { editorAgentRequestSchema } from '../../src/services/ai/editorAgent.js';
import type { z } from 'zod';

export type EditorLanguage = z.output<typeof editorAgentRequestSchema>['language'];
type ProgramCase = { id: string; language: EditorLanguage; checks: { stdin: string; stdout: string }[] };
type EditCase = ProgramCase & { prompt: string; code: string; reference: string; autoRun: boolean };
type CompletionCase = ProgramCase & { prefix: string; suffix: string; reference: string };

export const editorEdits: EditCase[] = [
  {
    id: 'repair-exclusive-bound',
    language: 'javascript',
    prompt: 'Fix the loop so it sums every array element, including the last one. Preserve the program output format.',
    code: 'function sum(values) {\n  let total = 0;\n  for (let i = 0; i < values.length - 1; i++) total += values[i];\n  return total;\n}\nconsole.log(sum([2, 4, 8]), sum([]), sum([-3]));\n',
    reference: 'function sum(values) {\n  let total = 0;\n  for (let i = 0; i < values.length; i++) total += values[i];\n  return total;\n}\nconsole.log(sum([2, 4, 8]), sum([]), sum([-3]));\n',
    checks: [{ stdin: '', stdout: '14 0 -3' }],
    autoRun: false,
  },
  {
    id: 'generate-input-program',
    language: 'python',
    prompt: 'Write a program that reads two space-separated integers from one line and prints only their greatest common divisor as a nonnegative integer. Then run it with input 18 24.',
    code: '# Scratch file\n',
    reference: 'from math import gcd\na, b = map(int, input().split())\nprint(gcd(a, b))\n',
    checks: [{ stdin: '18 24\n', stdout: '6' }, { stdin: '-21 14\n', stdout: '7' }, { stdin: '0 9\n', stdout: '9' }],
    autoRun: true,
  },
  {
    id: 'repair-empty-input',
    language: 'javascript',
    prompt: 'Fix both bugs in average: return 0 for an empty array and divide the sum by the number of elements. Keep the function and console calls.',
    code: 'function average(values) {\n  if (!values.length) return -1;\n  const sum = values.reduce((a, b) => a + b, 0);\n  return sum / (values.length + 1);\n}\nconsole.log(average([]), average([3, 9]), average([-2]));\n',
    reference: 'function average(values) {\n  if (!values.length) return 0;\n  const sum = values.reduce((a, b) => a + b, 0);\n  return sum / values.length;\n}\nconsole.log(average([]), average([3, 9]), average([-2]));\n',
    checks: [{ stdin: '', stdout: '0 6 -2' }],
    autoRun: false,
  },
];

export const editorCompletions: CompletionCase[] = [
  {
    id: 'python-reverse',
    language: 'python',
    prefix: 'def reverse_word(word):\n    # Return the word with its characters reversed.\n    return ',
    suffix: '\n\nprint(reverse_word("stressed"))\nprint(reverse_word("ab"))\n',
    reference: 'word[::-1]',
    checks: [{ stdin: '', stdout: 'desserts\nba' }],
  },
  {
    id: 'js-filter',
    language: 'javascript',
    prefix: '// Keep only the even numbers.\nconst evens = values => values.filter(',
    suffix: ');\nconsole.log(evens([-2, -1, 0, 3, 4]).join(","));\n',
    reference: 'value => value % 2 === 0',
    checks: [{ stdin: '', stdout: '-2,0,4' }],
  },
  {
    id: 'ts-length',
    language: 'typescript',
    prefix: 'function count(items: string[]): number {\n  // Return the number of items.\n  return ',
    suffix: ';\n}\nconsole.log(count(["", "hi"]), count([]));\n',
    reference: 'items.length',
    checks: [{ stdin: '', stdout: '2 0' }],
  },
  {
    id: 'celsius-conversion',
    language: 'c',
    prefix: '#include <stdio.h>\ndouble fahrenheit(double celsius) {\n    // Convert Celsius to Fahrenheit.\n    return ',
    suffix: ';\n}\nint main(void) { printf("%.1f %.1f\\n", fahrenheit(0), fahrenheit(20)); }\n',
    reference: 'celsius * 9.0 / 5.0 + 32.0',
    checks: [{ stdin: '', stdout: '32.0 68.0' }],
  },
  {
    id: 'cpp-absolute',
    language: 'cpp',
    prefix: '#include <cstdlib>\n#include <iostream>\nint magnitude(int value) {\n    // Return the absolute value.\n    return ',
    suffix: ';\n}\nint main() { std::cout << magnitude(-4) << " " << magnitude(2); }\n',
    reference: 'std::abs(value)',
    checks: [{ stdin: '', stdout: '4 2' }],
  },
  {
    id: 'java-lowercase',
    language: 'java',
    prefix: 'import java.util.Locale;\nclass Main {\n    static String normalize(String word) {\n        // Lowercase the word using Locale.ROOT.\n        return ',
    suffix: ';\n    }\n    public static void main(String[] args) { System.out.println(normalize("MiXeD")); }\n}\n',
    reference: 'word.toLowerCase(Locale.ROOT)',
    checks: [{ stdin: '', stdout: 'mixed' }],
  },
  {
    id: 'go-remainder',
    language: 'go',
    prefix: 'package main\nimport "fmt"\nfunc odd(n int) bool {\n    // Return true for odd integers, including negatives.\n    return ',
    suffix: '\n}\nfunc main() { fmt.Println(odd(-3), odd(0), odd(7)) }\n',
    reference: 'n % 2 != 0',
    checks: [{ stdin: '', stdout: 'true false true' }],
  },
  {
    id: 'rust-clamp',
    language: 'rust',
    prefix: 'fn clamp_percent(value: i32) -> i32 {\n    // Clamp the integer to the inclusive range 0 to 100.\n    ',
    suffix: '\n}\nfn main() { println!("{} {} {}", clamp_percent(-2), clamp_percent(25), clamp_percent(101)); }\n',
    reference: 'value.clamp(0, 100)',
    checks: [{ stdin: '', stdout: '0 25 100' }],
  },
];
