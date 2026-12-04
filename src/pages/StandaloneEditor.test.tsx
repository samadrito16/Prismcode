import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiRequest } from '../lib/api';
import { runJsInWorker } from '../services/clientExecution/jsWorkerRunner';
import { runPythonInPyodide } from '../services/clientExecution/pyodideRunner';
import StandaloneEditor, { SUPPORTED_LANGUAGES } from './StandaloneEditor';

vi.mock('@monaco-editor/react', () => ({ default: () => null }));
vi.mock('../context/AppContext', () => ({ useApp: () => ({ palette: 'default', theme: 'dark' }) }));
vi.mock('../hooks/useLivePageContext', () => ({ useLivePageContext: vi.fn() }));
vi.mock('../hooks/useAiInlineAutocomplete', () => ({
  useAiInlineAutocomplete: () => ({ status: 'idle', enabled: false }),
}));
vi.mock('../components/ai/FocusedAiCoach', () => ({ FocusedAiCoach: () => null }));
vi.mock('../lib/api', () => ({ apiRequest: vi.fn() }));
vi.mock('../services/clientExecution/jsWorkerRunner', () => ({ runJsInWorker: vi.fn() }));
vi.mock('../services/clientExecution/pyodideRunner', () => ({
  runPythonInPyodide: vi.fn(),
  prewarmPyodide: vi.fn(),
  subscribePyodideStatus: () => () => {},
}));

beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(SUPPORTED_LANGUAGES)('runs the $name starter through the editor and renders its output', async ({ id, defaultCode }) => {
  const stdout = `Output for ${id}`;
  const result = { success: true, verdict: 'Accepted', stdout, runtimeMs: 42, exitCode: 0 } as const;
  const stdin = '';
  if (id !== 'c') localStorage.setItem('prismcode-editor-lang', JSON.stringify(id));
  localStorage.setItem('prismcode-editor-stdin', JSON.stringify(stdin));
  if (id === 'java') {
    localStorage.setItem('prismcode-editor-code-java', JSON.stringify(defaultCode.replace('import java.util.stream.IntStream;\n', '')));
  }
  vi.mocked(apiRequest).mockResolvedValue(result);
  vi.mocked(runJsInWorker).mockResolvedValue({ ...result, engine: 'isolated-worker' });
  vi.mocked(runPythonInPyodide).mockResolvedValue({ ...result, engine: 'pyodide-wasm' });

  render(<StandaloneEditor />);
  if (id === 'c') {
    fireEvent.click(screen.getByRole('button', { name: 'Choose programming language' }));
    fireEvent.click(screen.getByRole('option', { name: /^C \.c$/ }));
  }
  fireEvent.click(screen.getAllByTitle('Run code (Ctrl+Enter)')[0]);
  await screen.findByText(stdout);

  if (id === 'python') {
    expect(runPythonInPyodide).toHaveBeenCalledWith(defaultCode, stdin, 10000, expect.any(Function));
    expect(apiRequest).not.toHaveBeenCalled();
  } else if (id === 'javascript' || id === 'typescript') {
    expect(runJsInWorker).toHaveBeenCalledWith(defaultCode, stdin, id === 'typescript', 5000);
    expect(apiRequest).not.toHaveBeenCalled();
  } else {
    expect(apiRequest).toHaveBeenCalledWith('/submissions/standalone/run', {
      method: 'POST',
      body: JSON.stringify({ code: defaultCode, language: id, stdin }),
    });
  }
});

const stdinPrograms = [
  ['python', 'print(input())'],
  ['javascript', 'console.log(readline())'],
  ['typescript', 'const value: string | null = prompt(); console.log(value)'],
  ['c', 'int n; scanf("%d", &n);'],
  ['cpp', 'int n; std::cin >> n;'],
  ['java', 'new Scanner(System.in).nextInt();'],
  ['rust', 'std::io::stdin().read_line(&mut line).unwrap();'],
  ['go', 'fmt.Scanln(&n)'],
] as const;

it.each(stdinPrograms)('focuses stdin and then returns to output for %s', async (id, code) => {
  const result = { success: true, verdict: 'Accepted', stdout: 'Output after input', runtimeMs: 42, exitCode: 0 } as const;
  localStorage.setItem('prismcode-editor-lang', JSON.stringify(id));
  localStorage.setItem(`prismcode-editor-code-${id}`, JSON.stringify(code));
  vi.mocked(apiRequest).mockResolvedValue(result);
  vi.mocked(runJsInWorker).mockResolvedValue({ ...result, engine: 'isolated-worker' });
  vi.mocked(runPythonInPyodide).mockResolvedValue({ ...result, engine: 'pyodide-wasm' });

  render(<StandaloneEditor />);
  fireEvent.click(screen.getAllByTitle('Run code (Ctrl+Enter)')[0]);
  const input = screen.getByRole('textbox', { name: 'Standard input (stdin)' });
  expect(document.activeElement).toBe(input);
  expect(apiRequest).not.toHaveBeenCalled();
  expect(runJsInWorker).not.toHaveBeenCalled();
  expect(runPythonInPyodide).not.toHaveBeenCalled();

  const stdin = '  41\n\n';
  fireEvent.change(input, { target: { value: stdin } });
  fireEvent.click(screen.getByRole('button', { name: 'Run with input' }));
  await screen.findByText(result.stdout);
  expect(screen.queryByRole('textbox', { name: 'Standard input (stdin)' })).toBeNull();
  if (id === 'python') {
    expect(runPythonInPyodide).toHaveBeenCalledWith(code, stdin, 10000, expect.any(Function));
  } else if (id === 'javascript' || id === 'typescript') {
    expect(runJsInWorker).toHaveBeenCalledWith(code, stdin, id === 'typescript', 5000);
  } else {
    expect(apiRequest).toHaveBeenCalledWith('/submissions/standalone/run', {
      method: 'POST', body: JSON.stringify({ code, language: id, stdin }),
    });
  }
});
