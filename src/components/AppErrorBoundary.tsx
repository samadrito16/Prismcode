import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { hasError: boolean };

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    if (import.meta.env.DEV) {
      console.error('Codewise render error:', error);
      return;
    }
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
    void fetch(apiBase + '/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'render_failure' }),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => undefined);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#141415', color: '#ededed', fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif" }}>
          <section style={{ width: 'min(100%, 640px)', border: '1px solid rgba(237, 237, 237, 0.08)', borderRadius: 16, padding: 24, background: '#19191b' }}>
            <p style={{ margin: 0, color: '#e5484d', fontSize: 12, fontWeight: 500 }}>Codewise encountered an error</p>
            <h1 style={{ margin: '8px 0', fontSize: 24, fontWeight: 500 }}>The page could not be rendered</h1>
            <p style={{ color: '#a1a1a6', lineHeight: 1.6, fontSize: 14 }}>Reload the page to continue.</p>
            <button onClick={() => window.location.reload()} style={{ marginTop: 12, border: 0, borderRadius: 8, padding: '8px 16px', background: '#ededed', color: '#141415', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>Reload Codewise</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
