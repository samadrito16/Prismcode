import { Code2, Loader2, RefreshCw, AlertTriangle } from 'lucide-react';
import { CodewiseMark } from '../CodewiseLogo';

interface AuthStatusScreenProps {
  type: 'loading' | 'error';
  message?: string;
  onRetry?: () => void;
}

export default function AuthStatusScreen({
  type,
  message,
  onRetry,
}: AuthStatusScreenProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div
        className="page-content max-w-md w-full rounded-2xl border p-8 text-center"
        style={{
          background: 'var(--ca-surface)',
          borderColor: 'var(--ca-border)',
        }}
      >
        <div className="flex justify-center mb-6">
          <CodewiseMark size={56} />
        </div>

        {type === 'loading' ? (
          <>
            <h2 className="text-xl font-semibold font-display text-primary mb-2">
              Connecting to Codewise
            </h2>
            <p className="text-sm text-muted mb-6">
              Restoring your authenticated developer session…
            </p>
            <div className="flex justify-center">
              <Loader2 className="animate-spin text-primary" size={26} />
            </div>
          </>
        ) : (
          <>
            <div className="inline-flex p-3 rounded-full bg-rose-500/10 text-rose-500 mb-4">
              <AlertTriangle size={24} />
            </div>
            <h2 className="text-xl font-semibold font-display text-primary mb-2">
              Connection Notice
            </h2>
            <p className="text-sm text-muted mb-6">
              {message || 'Unable to connect to the Codewise server. Please ensure the backend is running.'}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="button-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium text-sm transition-colors"
              >
                <RefreshCw size={16} />
                Try Again
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
