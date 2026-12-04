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
    expect(runJsInWorker).toHaveBeenCalledWith(defaultCode, stdin, id === 'typescript', 5000, { ended: false });
    expect(apiRequest).not.toHaveBeenCalled();
  } else {
    expect(apiRequest).toHaveBeenCalledWith('/submissions/standalone/run', {
      method: 'POST',
      body: JSON.stringify({ code: defaultCode, language: id, stdin }),
    });
  }
});

const stdinPrograms = [
  ['c', 'int n; scanf("%d", &n);'],
  ['cpp', 'int n; std::cin >> n;'],
  ['java', 'new Scanner(System.in).nextInt();'],
  ['rust', 'std::io::stdin().read_line(&mut line).unwrap();'],
  ['go', 'fmt.Scanln(&n)'],
] as const;

it.each(stdinPrograms)('accepts compiled program input in the output console for %s', async (id, code) => {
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
  expect(apiRequest).toHaveBeenCalledWith('/submissions/standalone/run', {
    method: 'POST', body: JSON.stringify({ code, language: id, stdin }),
  });
});

it('shows a prompt and accepts multiple lines in the output console', async () => {
  localStorage.setItem('prismcode-editor-lang', JSON.stringify('javascript'));
  const result = { success: true, verdict: 'Accepted', runtimeMs: 1, engine: 'isolated-worker' } as const;
  vi.mocked(runJsInWorker)
    .mockResolvedValueOnce({ ...result, stdout: 'First name?', needsInput: true })
    .mockResolvedValueOnce({ ...result, stdout: 'First name?\nLast name?', needsInput: true })
    .mockResolvedValueOnce({ ...result, stdout: 'First name?\nLast name?\nHello, Ada Lovelace' });

  render(<StandaloneEditor />);
  expect(screen.queryByText(/Ready when you are/)).toBeNull();
  expect(screen.queryByRole('tab', { name: /input/i })).toBeNull();
  fireEvent.click(screen.getByTitle('Run code (Ctrl+Enter)'));
  let input = await screen.findByRole('textbox', { name: 'Standard input (stdin)' });
  expect(screen.getByText('First name?')).toBeTruthy();
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: 'Ada' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  input = await screen.findByRole('textbox', { name: 'Standard input (stdin)' });
  expect(screen.getByText(/Last name/)).toBeTruthy();
  fireEvent.change(input, { target: { value: 'Lovelace' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await screen.findByText(/Hello, Ada Lovelace/);
  expect(screen.queryByRole('textbox', { name: 'Standard input (stdin)' })).toBeNull();
  expect(runJsInWorker).toHaveBeenLastCalledWith(expect.any(String), 'Ada\nLovelace\n', false, 5000, { ended: false });
});

it('defaults to a resizable right console and offers a single layout switch', () => {
  render(<StandaloneEditor />);
  expect(screen.getByText('Output').parentElement?.classList.contains('standalone-output-label')).toBe(true);
  expect(screen.getByTitle('Run code (Ctrl+Enter)').classList.contains('standalone-run-beam')).toBe(true);
  expect(screen.queryByTitle('Collapse console (Alt+J)')).toBeNull();
  expect(screen.queryByRole('button', { name: /move output|provide input/i })).toBeNull();
  const separator = screen.getByRole('separator', { name: 'Resize editor and output' });
  expect(separator.getAttribute('aria-valuenow')).toBe('60');
  fireEvent.keyDown(separator, { key: 'ArrowRight' });
  expect(separator.getAttribute('aria-valuenow')).toBe('65');
  fireEvent.click(screen.getByTitle('Switch to bottom console layout'));
  expect(screen.queryByRole('separator')).toBeNull();
  fireEvent.click(screen.getByTitle('Switch to side console layout'));
  expect(screen.getByRole('separator').getAttribute('aria-valuenow')).toBe('65');
});

it.each([
  ['python', 'import sys\nprint(sys.stdin.read())'],
  ['javascript', 'console.log(stdin)'],
  ['typescript', 'console.log(readAll())'],
] as const)('automatically asks for full stdin in the %s console', async (language, code) => {
  localStorage.setItem('prismcode-editor-lang', JSON.stringify(language));
  localStorage.setItem(`prismcode-editor-code-${language}`, JSON.stringify(code));
  render(<StandaloneEditor />);
  fireEvent.click(screen.getByTitle('Run code (Ctrl+Enter)'));
  expect(await screen.findByRole('textbox', { name: 'Standard input (stdin)' })).toBe(document.activeElement);
  expect(runPythonInPyodide).not.toHaveBeenCalled();
  expect(runJsInWorker).not.toHaveBeenCalled();
});
