import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, Loader2, Mail, ArrowRight, Code2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CodewiseMark } from '../components/CodewiseLogo';

interface VerifyEmailProps {
  isModal?: boolean;
  onClose?: () => void;
}

export default function VerifyEmail({ isModal = false, onClose }: VerifyEmailProps) {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const { user, verifyEmail, resendVerification } = useAuth();

  const [state, setState] = useState<'verifying' | 'success' | 'error' | 'idle'>(token ? 'verifying' : 'idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resendEmail, setResendEmail] = useState(user?.email || '');
  const [isResending, setIsResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const activeToken = token;
    let cancelled = false;

    async function processToken() {
      try {
        await verifyEmail(activeToken);
        if (!cancelled) {
          setState('success');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'The verification token is invalid or has expired.';
          setErrorMessage(msg);
          setState('error');
        }
      }
    }

    void processToken();

    return () => {
      cancelled = true;
    };
  }, [token, verifyEmail]);

  async function handleResend(e: FormEvent) {
    e.preventDefault();
    if (isResending || !resendEmail.trim()) return;

    setIsResending(true);
    setResendNotice(null);
    try {
      const res = await resendVerification(resendEmail.trim());
      setResendNotice(res.message || 'If that account exists, a new verification link has been dispatched.');
    } catch (err: unknown) {
      setResendNotice(err instanceof Error ? err.message : 'Unable to dispatch verification email. Please try again.');
    } finally {
      setIsResending(false);
    }
  }

  return (
    <div className={isModal ? 'relative w-full' : 'min-h-[85vh] flex items-center justify-center py-6 px-4'}>
      <div className="glass-auth-card apple-glass-sheet relative z-10 mx-auto w-full max-w-[440px] overflow-hidden rounded-2xl p-6 sm:p-8 text-center">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="apple-press absolute right-4 top-4 z-30 flex h-8 w-8 items-center justify-center rounded-full bg-black/5 hover:bg-black/10 text-muted hover:text-primary dark:bg-white/10 dark:hover:bg-white/20 transition-colors"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        )}
        {/* Top Centered Brand Icon Badge */}
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/25 dark:bg-white/10 border border-white/40 dark:border-white/15 mb-4">
          <CodewiseMark size={28} />
        </div>

        {state === 'verifying' && (
          <div className="py-4">
            <h2 className="text-xl font-semibold font-display text-primary mb-2">
              Verifying Your Email
            </h2>
            <p className="text-sm text-muted mb-6">
              Please wait while we confirm your email address…
            </p>
            <div className="flex justify-center">
              <Loader2 className="animate-spin text-primary" size={28} />
            </div>
          </div>
        )}

        {state === 'success' && (
          <div className="py-4">
            <div className="inline-flex p-3 rounded-full bg-emerald-500/10 text-emerald-500 mb-4 border border-emerald-500/20">
              <CheckCircle2 size={32} />
            </div>
            <h2 className="text-2xl font-semibold font-display text-primary mb-2">
              Email Verified
            </h2>
            <p className="text-sm text-muted mb-6 leading-relaxed">
              Your Codewise account has been verified successfully. You have full access to problem tracking, submissions, and discussions.
            </p>
            <button
              type="button"
              onClick={() => navigate('/dashboard', { replace: true })}
              className="btn-primary apple-press w-full py-2.5 flex items-center justify-center gap-2 text-sm font-medium"
            >
              <span>Continue to Dashboard</span>
              <ArrowRight size={16} />
            </button>
          </div>
        )}

        {(state === 'error' || state === 'idle') && (
          <div className="py-2">
            <div className="inline-flex p-3 rounded-full bg-rose-500/10 text-rose-500 mb-4 border border-rose-500/20">
              <AlertTriangle size={30} />
            </div>
            <h2 className="text-xl font-semibold font-display text-primary mb-2">
              {state === 'error' ? 'Verification Link Expired' : 'Email Verification'}
            </h2>
            <p className="text-xs text-muted mb-6 leading-relaxed">
              {errorMessage || 'Verification links expire after 24 hours for security. Enter your email address to receive a fresh verification link.'}
            </p>

            <form onSubmit={handleResend} className="space-y-3.5 text-left">
              <div>
                <label className="block text-xs font-medium text-primary mb-1.5" htmlFor="verify-email-input">
                  Your Account Email
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="verify-email-input"
                    type="email"
                    required
                    value={resendEmail}
                    onChange={(e) => setResendEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="glass-auth-input w-full rounded-full pl-10 pr-4 py-2 text-xs sm:text-sm transition-colors focus:outline-hidden"
                  />
                </div>
              </div>

              {resendNotice && (
                <div
                  className="rounded-xl border p-3 text-xs"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 30%, transparent)',
                    backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                    color: 'var(--ca-accent-solid)',
                  }}
                >
                  {resendNotice}
                </div>
              )}

              <button
                type="submit"
                disabled={isResending || !resendEmail.trim()}
                className="glass-auth-submit-btn apple-press w-full py-2.5 rounded-full flex items-center justify-center gap-2 text-xs sm:text-sm font-medium disabled:opacity-50 transition-colors"
              >
                {isResending ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Sending Link…</span>
                  </>
                ) : (
                  <span>Send Verification Link</span>
                )}
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-dashed" style={{ borderColor: 'var(--ca-border)' }}>
              <Link to="/login" className="text-xs text-muted hover:text-primary transition font-medium">
                Return to Sign In
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
