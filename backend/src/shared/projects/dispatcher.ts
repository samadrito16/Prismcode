export function projectDispatcherSource() {
  return `async function dispatchRequest(handler, { path = '/', method = 'GET', headers, body } = {}) {
    const request = new Request(new URL(path, 'https://workspace.invalid'), { method, headers,
      body: body === undefined ? undefined : JSON.stringify(body) });
    const response = await handler(request);
    if (!(response instanceof Response)) throw new TypeError('Return a Response from the route handler.');
    return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
  }`;
}
