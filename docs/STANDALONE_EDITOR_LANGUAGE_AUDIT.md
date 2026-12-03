# Standalone editor language audit

**Baseline audit, December 3, 2026 · Local PrismCode at `http://localhost:8139/editor`**

All seven languages offered by the standalone editor have at least one reproducible execution or output issue. This audit covered the editor’s execution paths. The authenticated browser Run button and console were not exercised end to end because browser automation stopped when it could no longer verify the current URL.

## Results

| Language | What worked | What failed |
| --- | --- | --- |
| Python 3 | Pyodide 0.26.4 initialized. `print(6*7)` and an `input()` calculation both produced `42`. An exception surfaced, and the next run succeeded. | `print(42,end="")` reported success with empty output. |
| JavaScript | Synchronous output and `readline()` both produced `42`. A thrown error was reported. | `Promise.resolve(42).then(x=>console.log(x))` reported success with empty output. |
| TypeScript | A typed calculation and a typed `readline()` calculation both produced `42`. | A valid `enum` failed with `Unexpected reserved word`. `console.log("public hello")` printed `hello`. |
| C++ | A program reading `41` produced `42` in `cases[0].actual`. | Empty input returned HTTP 404 `Problem not found`. With input, the same execution path returned `Wrong Answer` and omitted top-level stdout. |
| Java | A program reading `41` produced `42` in `cases[0].actual`. | Same 404 and missing output as C++. |
| Rust | A program reading `41` produced `42` in `cases[0].actual`. | Same 404 and missing output as C++. |
| Go | A program reading `41` produced `42` in `cases[0].actual`. | Same 404 and missing output as C++. |

The compiled language checks called the live API through Vite with the same `scratchpad` payload the editor sends. Python ran the editor’s actual worker script with the pinned Pyodide runtime in a Node harness. JavaScript and TypeScript ran the actual worker runner in a Node harness with a Web Worker adapter. The existing `node scripts/test_client_execution.mjs` checks passed, but that script checks routing by source inspection and exercises a copied TypeScript cleaner. It does not cover the live API or the failures above.

## Causes and repair plan

1. **C++, Java, Rust, and Go**. The editor sends `problemId: 'scratchpad'` to the catalog judge. The judge rejects unknown problem IDs when input is empty. With input present, it compares the program’s output against an empty expected value and returns it as a judged result. The editor reads only top-level `stdout` and `stderr`, so it shows the verdict without the actual output. Add an authenticated standalone run endpoint backed by the existing isolated compiler service. Accept either empty or populated stdin and pass it unchanged, including spaces and trailing newlines. Return process status, stdout, stderr, and timing without grading. Preserve rate limits, quota checks, and isolated execution. Map compiler errors, runtime errors, timeouts, and provider failures to distinct console messages. Leave the catalog judge contract intact.
2. **TypeScript**. The editor substitutes regular expressions for transpilation. Those expressions leave valid TypeScript constructs in place and can rewrite string literals before execution. Use a real transpiler loaded only when TypeScript runs. Report syntax diagnostics before execution. Document whether imports and type checking are supported. Test typed input, enums, generics, and exact string output.
3. **JavaScript and TypeScript async output**. The worker posts success as soon as the synchronous wrapper returns. Define how the editor supports async code, including top-level `await` and returned promises, and wait for the supported work to finish before sending output. Keep the hard timeout and worker cleanup. Verify resolved and rejected promises, synchronous programs, and timeout recovery.
4. **Python**. The worker uses batched output callbacks and returns while output without a newline can still be buffered. Flush both streams before returning results, including on error, or use an output bridge that captures partial writes. Verify `print(..., end="")`, `sys.stderr.write(...)` without a newline, and a clean subsequent run.

## Acceptance checks for the repair

- Run all seven languages from the signed-in `/editor` page using fresh drafts. Check each starter program, output with no input, output using input, and a language error. Confirm the visible console and Run button recover after each failure.
- For C++, Java, Rust, and Go, verify raw stdin including leading spaces and a trailing newline, successful process exits without output, compilation errors, runtime errors, timeouts, and provider failure messages. Confirm catalog problems still grade against expected values.
- Keep automated coverage for Python partial output, TypeScript string preservation and enums, and JavaScript/TypeScript async output. Exercise the real runner modules so the tests fail if production behavior regresses.

## Editor behavior after the repair

- The standalone editor sends C++, Java, Rust, and Go programs and their stdin to the cloud compiler and displays the program output and process status.
- JavaScript and TypeScript support top-level `await` and returned promises. Await asynchronous work before the script finishes to include its output.
- TypeScript runs one script at a time. It transpiles the code and reports syntax errors. The runner skips type checking and rejects static imports and exports.
- Python captures partial writes to both output streams, including output printed before an exception.
- Java's starter imports `IntStream`. An untouched copy of the previous starter is upgraded when the editor loads it.
- Run `node scripts/test_client_execution.mjs` to check JavaScript and TypeScript. Set `PRISMCODE_TEST_PYODIDE_DIR` to the local Pyodide 0.26.4 distribution to include Python's partial output check.
