import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  GraduationCap,
  Linkedin,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  displayCertificateId,
  getLinkedInCertAddUrl,
  getLinkedInSharePostUrl,
  generateCertificateAnnouncement,
} from '../../lib/certificates';
import type { IssuedCertificate } from '../../types';

interface CertificateCardProps {
  certificate: IssuedCertificate;
  isOwner?: boolean;
}

export default function CertificateCard({ certificate, isOwner = false }: CertificateCardProps) {
  const [copied, setCopied] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const issueDateFormatted = new Date(certificate.issueDate).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const certificateId = displayCertificateId(certificate.id);
  const verifyUrl = `${appOrigin}/verify/${certificateId}`;
  const linkedInAddUrl = getLinkedInCertAddUrl(certificate, appOrigin);
  const linkedInShareUrl = getLinkedInSharePostUrl(verifyUrl);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(verifyUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyAnnouncement = () => {
    const text = generateCertificateAnnouncement(certificate, verifyUrl);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div
        className="overview-card-interactive relative overflow-hidden rounded-xl border border-amber-500/30 p-5 transition-colors hover:border-amber-500/50"
        style={{ background: 'var(--ca-surface)' }}
      >
        {/* Codewise Seal Watermark */}
        <div className="pointer-events-none absolute -right-6 -bottom-6 opacity-10 text-amber-500">
          <ShieldCheck size={160} />
        </div>

        {/* Top Header: Badge, Issuer & Credential ID */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500 border border-amber-500/30">
              <GraduationCap size={16} />
            </span>
            <div>
              <p className="text-xs font-medium text-amber-500">
                Codewise • Verified Credential
              </p>
              <p className="text-xs font-medium text-muted">Issued on {issueDateFormatted}</p>
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-mono text-muted"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
          >
            <ShieldCheck size={12} className="text-emerald-500" />
            <span className="select-all">{certificateId}</span>
          </div>
        </div>

        {/* Certificate Title & Recipient */}
        <div className="mt-3">
          <h3 className="text-base font-semibold text-primary tracking-tight sm:text-lg">
            {certificate.title}
          </h3>
          <p className="mt-1 text-xs text-muted leading-relaxed line-clamp-2">
            {certificate.description}
          </p>
        </div>

        {/* Key Metrics */}
        <div
          className="mt-3 grid grid-cols-3 gap-2 rounded-xl border p-2.5 text-center"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
        >
          <div>
            <p className="text-xs font-medium text-muted">Solved</p>
            <p className="text-sm font-semibold text-primary tabular-nums">{certificate.metrics.solvedCount}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted">Mediums</p>
            <p className="text-sm font-semibold text-amber-500 tabular-nums">{certificate.metrics.mediumCount}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted">Hards</p>
            <p className="text-sm font-semibold text-rose-500 tabular-nums">{certificate.metrics.hardCount}</p>
          </div>
        </div>

        {/* Skills pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {certificate.skills.map((skill) => (
            <span
              key={skill}
              className="tag-pill"
            >
              {skill}
            </span>
          ))}
        </div>

        {/* Actions: Add to LinkedIn & View Certificate */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--ca-border)' }}>
          <Link
            to={`/verify/${certificateId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-amber-500 transition-colors"
          >
            <span>View Proof Page</span>
            <ExternalLink size={13} />
          </Link>

          <div className="flex items-center gap-2">
            {/* 1-Click Add to LinkedIn Profile */}
            <a
              href={linkedInAddUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="apple-press inline-flex items-center gap-1.5 rounded-lg bg-[#0A66C2] hover:bg-[#004182] px-3 py-1.5 text-xs font-medium text-white transition-colors"
              title="Add this verified certificate directly to your LinkedIn Licenses & Certifications"
            >
              <Linkedin size={14} className="fill-current" />
              <span>Add to LinkedIn</span>
            </a>

            {/* Share Menu */}
            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="btn-secondary apple-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
              title="Share certificate"
            >
              <Share2 size={13} />
              <span>Share</span>
            </button>
          </div>
        </div>
      </div>

      {/* Share Modal Dialog */}
      {isShareModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="apple-glass-sheet w-full max-w-md rounded-2xl border p-6 text-primary" style={{ borderColor: 'var(--ca-border)' }}>
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--ca-border)' }}>
              <div className="flex items-center gap-2">
                <Share2 size={18} className="text-amber-500" />
                <h4 className="text-base font-semibold">Share Verified Credential</h4>
              </div>
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="p-1 text-muted hover:text-primary transition-colors"
                aria-label="Close share dialog"
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-3 text-xs text-muted leading-relaxed">
              Share your official certificate with recruiters and peers. Anyone can verify your solve count and runtime metrics.
            </p>

            <div className="mt-4 space-y-3">
              {/* Direct LinkedIn Share */}
              <a
                href={linkedInShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between w-full p-3 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-500 transition-colors font-medium text-xs"
              >
                <div className="flex items-center gap-2">
                  <Linkedin size={18} className="fill-current text-[#0A66C2]" />
                  <span>Post announcement on LinkedIn Feed</span>
                </div>
                <ExternalLink size={14} />
              </a>

              {/* Pre-composed Announcement Text */}
              <div>
                <label className="text-xs font-medium text-muted block mb-1">
                  Pre-composed LinkedIn / Resume Announcement
                </label>
                <textarea
                  readOnly
                  rows={4}
                  value={generateCertificateAnnouncement(certificate, verifyUrl)}
                  className="w-full rounded-xl border p-2.5 text-xs text-primary font-mono resize-none focus:outline-hidden"
                  style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCopyAnnouncement}
                  className="btn-primary apple-press flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-medium text-xs"
                >
                  {copied ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied Announcement' : 'Copy Announcement Text'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="btn-secondary apple-press inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-medium text-xs"
                >
                  <Copy size={14} />
                  <span>Copy Link</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
