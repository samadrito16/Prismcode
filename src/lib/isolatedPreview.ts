const PREVIEW_POLICY = [
  "default-src 'none'", "script-src 'unsafe-inline' 'unsafe-eval'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'media-src data: blob:', 'font-src data:', "connect-src 'none'",
  "form-action 'none'", "base-uri 'none'",
].join('; ');

export function restrictPreviewHtml(html: string, allowBlobWorker = false): string {
  const policy = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}${allowBlobWorker ? "; worker-src blob:" : ""}">`;
  const doctype = /^\s*<!doctype\s+html\s*>/i.exec(html);
  return doctype ? doctype[0] + policy + html.slice(doctype[0].length) : policy + html;
}

/** Serialize data embedded in script markup without allowing markup delimiters. */
export function scriptLiteral(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** Reports from browser-only exercises are for local feedback, never server verification. */
export function runIsolatedPreview<T>(program: string, html = '<!doctype html><html><body></body></html>', allowBlobWorker = false): Promise<T> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    const requestId = crypto.randomUUID();
    iframe.hidden = true;
    iframe.setAttribute('sandbox', 'allow-scripts');
    const script = `<script>
      (function () {
        const report = parent.postMessage.bind(parent);
        const id = ${scriptLiteral(requestId)};
        const run = Function;
        window.addEventListener('load', async function () {
          try {
            const result = await run(${scriptLiteral(program)})();
            report({ id, result }, '*');
          } catch (error) {
            report({ id, error: String(error && error.message || error) }, '*');
          }
        }, { once: true });
      })();
    </script>`;
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('The local test runner did not finish in time.'));
    }, 6500);
    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener('message', handleResult);
      iframe.remove();
    }
    function handleResult(event: MessageEvent) {
      if (event.source !== iframe.contentWindow || event.origin !== 'null' || event.data?.id !== requestId) return;
      cleanup();
      if (typeof event.data.error === 'string') reject(new Error(event.data.error.slice(0, 500)));
      else resolve(event.data.result as T);
    }
    window.addEventListener('message', handleResult);
    // Register before learner scripts run so they cannot replace the listener or report channel.
    const doctype = /^\s*<!doctype\s+html\s*>/i.exec(html)?.[0] ?? '';
    iframe.srcdoc = restrictPreviewHtml(doctype + script + html.slice(doctype.length), allowBlobWorker);
    document.body.append(iframe);
  });
}
