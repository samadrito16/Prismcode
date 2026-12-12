import { useState } from 'react';
import { Award, CheckCircle2, Copy, Lock, Share2 } from 'lucide-react';
import { displayBadgeVerificationHash, getBadgeTierClasses, getLinkedInSharePostUrl } from '../../lib/certificates';
import type { VerifiedBadge } from '../../types';

interface VerifiedBadgeCardProps {
  badge: VerifiedBadge;
  profileUrl?: string;
  isOwner?: boolean;
}

export default function VerifiedBadgeCard({ badge, profileUrl, isOwner }: VerifiedBadgeCardProps) {
  const [copied, setCopied] = useState(false);
  const tierClasses = getBadgeTierClasses(badge.tier);

  const handleCopyHash = () => {
    if (!badge.verificationHash) return;
    navigator.clipboard.writeText(displayBadgeVerificationHash(badge.verificationHash));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareLinkedIn = () => {
    const url = profileUrl || window.location.href;
    const shareUrl = getLinkedInSharePostUrl(url);
    window.open(shareUrl, '_blank', 'noopener,noreferrer,width=600,height=600');
  };

  return (
    <div
      className={`group overview-card-interactive relative flex flex-col justify-between p-4 rounded-xl border transition-colors ${
        badge.unlocked
          ? `${tierClasses.border} ${tierClasses.bg}`
          : 'opacity-65 hover:opacity-90'
      }`}
      style={!badge.unlocked ? { borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' } : undefined}
    >
      {/* Top row: Badge icon, category & tier */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-lg border ${
                badge.unlocked
                  ? `${tierClasses.badgePill}`
                  : 'text-muted'
              }`}
              style={!badge.unlocked ? { borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' } : undefined}
            >
              {badge.unlocked ? <Award size={20} className={tierClasses.text} /> : <Lock size={18} />}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-primary tracking-tight">{badge.title}</span>
                {badge.unlocked && (
                  <span title="Verified Credential" className="shrink-0 flex items-center">
                    <CheckCircle2 size={13} className="text-emerald-500" />
                  </span>
                )}
              </div>
              <span className="text-xs font-medium text-muted">
                {badge.category} • {badge.tier}
              </span>
            </div>
          </div>

          {/* Tier Pill */}
          <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${tierClasses.badgePill}`}>
            {badge.tier}
          </span>
        </div>

        {/* Description */}
        <p className="mt-2.5 text-xs text-muted leading-relaxed">{badge.description}</p>
      </div>

      {/* Bottom row: Progress or Verification Details */}
      <div className="mt-4 pt-3 border-t" style={{ borderColor: 'var(--ca-border)' }}>
        {badge.unlocked ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono text-muted select-all">
                {displayBadgeVerificationHash(badge.verificationHash)}
              </span>
              <button
                type="button"
                onClick={handleCopyHash}
                className="apple-press p-1 rounded-sm text-muted hover:text-primary hover:bg-[var(--ca-surface-muted)] transition-colors"
                title="Copy verification code"
                aria-label="Copy verification code"
              >
                {copied ? <CheckCircle2 size={12} className="text-emerald-500" /> : <Copy size={12} />}
              </button>
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={handleShareLinkedIn}
                className="apple-press inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs font-medium text-blue-500 hover:bg-blue-500/10 border border-blue-500/20 transition-colors"
                title="Share this achievement on LinkedIn"
              >
                <Share2 size={11} />
                <span>Share</span>
              </button>
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between text-xs text-muted mb-1.5 font-medium tabular-nums">
              <span>Progress</span>
              <span>{badge.progressLabel}</span>
            </div>
            <div className="progress-track w-full">
              <div
                className="progress-fill"
                style={{ width: `${Math.min(100, Math.round((badge.progress / Math.max(1, badge.target)) * 100))}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
