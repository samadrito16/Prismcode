import type { IssuedCertificate, VerifiedBadge } from '../types';

export function displayCertificateId(id: string): string {
  return id.replace(/^PRISM-CERT-/i, 'CODEWISE-CERT-');
}

export function displayBadgeVerificationHash(hash?: string | null): string {
  if (!hash) return 'CODEWISE-VERIFIED';
  return hash
    .replace(/^PRISM-BDG-/i, 'CODEWISE-BDG-')
    .replace(/^PRISM-VERIFIED$/i, 'CODEWISE-VERIFIED');
}

/**
 * Returns the official LinkedIn 1-Click "Add to Licenses & Certifications" URL.
 * See LinkedIn documentation:
 * https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=...
 */
export function getLinkedInCertAddUrl(cert: IssuedCertificate, originUrl?: string): string {
  const base = 'https://www.linkedin.com/profile/add';
  const issueDate = new Date(cert.issueDate);
  const issueYear = issueDate.getFullYear();
  const issueMonth = issueDate.getMonth() + 1;

  const appOrigin = originUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const certId = displayCertificateId(cert.id);
  const certUrl = `${appOrigin}/verify/${certId}`;

  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: cert.title,
    organizationName: 'Codewise',
    issueYear: String(issueYear),
    issueMonth: String(issueMonth),
    certUrl,
    certId,
  });

  return `${base}?${params.toString()}`;
}

/**
 * Returns LinkedIn share post URL with pre-filled announcement text.
 */
export function getLinkedInSharePostUrl(shareUrl: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
}

/**
 * Returns Twitter / X share intent URL.
 */
export function getTwitterShareUrl(text: string, shareUrl: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
}

/**
 * Pre-composes a celebratory, professional announcement students can post on LinkedIn.
 */
export function generateCertificateAnnouncement(cert: IssuedCertificate, verifyUrl: string): string {
  return `I earned the ${cert.title} verified certificate on Codewise.

Key Verified Metrics:
• ${cert.metrics.solvedCount} Algorithmic Problems Solved
• ${cert.metrics.mediumCount} Medium-tier Problems Solved
• Verifiable credential ID: ${displayCertificateId(cert.id)}

Verified credential:
${verifyUrl}

#Algorithms #DataStructures #Coding #SoftwareEngineering #Codewise #ProblemSolving #CareerGrowth`;
}

/**
 * Pre-composes an announcement for sharing an unlocked verified badge.
 */
export function generateBadgeAnnouncement(badge: VerifiedBadge, profileUrl: string): string {
  return `Unlocked the verified "${badge.title}" badge on Codewise.

${badge.description}
Credential ID: ${displayBadgeVerificationHash(badge.verificationHash)}

Verified solving profile:
${profileUrl}

#CompetitiveProgramming #SoftwareDevelopment #TechSkills #Algorithms`;
}

/**
 * Returns color classes and styling based on badge tier.
 */
export function getBadgeTierClasses(tier: string) {
  switch (tier.toLowerCase()) {
    case 'diamond':
      return {
        border: 'border-cyan-500/40 hover:border-cyan-400',
        bg: 'bg-cyan-500/10',
        text: 'text-cyan-400 dark:text-cyan-300',
        badgePill: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
        glow: '',
      };
    case 'platinum':
      return {
        border: 'border-purple-500/40 hover:border-purple-400',
        bg: 'bg-purple-500/10',
        text: 'text-purple-400 dark:text-purple-300',
        badgePill: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
        glow: '',
      };
    case 'gold':
      return {
        border: 'border-amber-500/40 hover:border-amber-400',
        bg: 'bg-amber-500/10',
        text: 'text-amber-400 dark:text-amber-300',
        badgePill: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
        glow: '',
      };
    case 'silver':
      return {
        border: 'border-slate-400/40 hover:border-slate-300',
        bg: 'bg-slate-400/10',
        text: 'text-slate-300 dark:text-slate-200',
        badgePill: 'bg-slate-400/20 text-slate-300 border-slate-400/30',
        glow: '',
      };
    case 'bronze':
    default:
      return {
        border: 'border-amber-700/40 hover:border-amber-600',
        bg: 'bg-amber-700/10',
        text: 'text-amber-600 dark:text-amber-500',
        badgePill: 'bg-amber-700/20 text-amber-600 border-amber-700/30',
        glow: '',
      };
  }
}
