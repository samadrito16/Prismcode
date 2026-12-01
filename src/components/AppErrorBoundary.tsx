import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { hasError: boolean; message: string };

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'An unexpected rendering error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PrismCode render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#141415', color: '#ededed', fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif" }}>
          <section style={{ width: 'min(100%, 640px)', border: '1px solid rgba(237, 237, 237, 0.08)', borderRadius: 16, padding: 24, background: '#19191b' }}>
            <p style={{ margin: 0, color: '#e5484d', fontSize: 12, fontWeight: 500 }}>PrismCode encountered an error</p>
            <h1 style={{ margin: '8px 0', fontSize: 24, fontWeight: 500 }}>The page could not be rendered</h1>
            <p style={{ color: '#a1a1a6', lineHeight: 1.6, fontSize: 14 }}>Copy this message when reporting the issue. Full details are also available in the browser console.</p>
            <pre style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', padding: 12, borderRadius: 8, background: '#121214', border: '1px solid rgba(237, 237, 237, 0.08)', color: '#e5484d', fontSize: 12 }}>{this.state.message}</pre>
            <button onClick={() => window.location.reload()} style={{ marginTop: 12, border: 0, borderRadius: 8, padding: '8px 16px', background: '#ededed', color: '#141415', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>Reload PrismCode</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
