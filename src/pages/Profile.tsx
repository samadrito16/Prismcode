import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  Building,
  Check,
  CheckCircle2,
  Clock,
  Clock3,
  Code2,
  Copy,
  ExternalLink,
  EyeOff,
  Flame,
  Globe,
  GraduationCap,
  ImagePlus,
  Linkedin,
  Link2,
  Lock,
  Mail,
  MapPin,
  Pencil,
  RotateCcw,
  Save,
  Share2,
  Shield,
  ShieldCheck,
  Trash2,
  Trophy,
  UserRound,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import ProfileAvatar from '../components/ProfileAvatar';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ErrorAlert from '../components/ui/ErrorAlert';
import VerifiedBadgeCard from '../components/profile/VerifiedBadgeCard';
import CertificateCard from '../components/profile/CertificateCard';
import ClaimCertificateModal from '../components/profile/ClaimCertificateModal';
import { fetchMyCertificates } from '../services/certificatesService';
import { getLinkedInSharePostUrl } from '../lib/certificates';
import type { CertificateTrack, IssuedCertificate, VerifiedBadge } from '../types';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import {
  buildDifficultyStats,
  buildMilestoneAchievements,
  buildPeriodSummary,
  buildTopicMastery,
  formatSolveTime,
} from '../lib/analytics';
import {
  AVATAR_COLOR_PRESETS,
  MAX_BIO_LENGTH,
  MAX_DISPLAY_NAME_LENGTH,
  compressAvatarFile,
  getAvatarColorPreset,
  isSafeAvatarImageUrl,
} from '../lib/profileStorage';
import {
  countDailyCompletions,
  formatActivityTime,
  formatDuration,
  getBestStreak,
  getCurrentStreak,
} from '../lib/progress';
import type { AvatarColorId, AvatarMode, ProfileVisibility } from '../types';

interface ProfileDraft {
  displayName: string;
  bio: string;
  avatarMode: AvatarMode;
  avatarColor: AvatarColorId;
  avatarImage: string;
  visibility: ProfileVisibility;
  pronouns: string;
  company: string;
  university: string;
  location: string;
  displayLocalTime: boolean;
  publicEmail: string;
  website: string;
  socialLinks: string[];
}

export default function Profile() {
  const { user } = useAuth();
  const {
    profile,
    updateProfile,
    resetProfile,
    privacySettings,
    problems,
    solvedIds,
    activityLog,
    submissions,
    dailyChallengeByDate,
    dailyCompletions,
  } = useApp();

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(() => ({
    displayName: profile.displayName,
    bio: profile.bio,
    avatarMode: profile.avatarMode,
    avatarColor: profile.avatarColor,
    avatarImage: profile.avatarImage,
    visibility: profile.visibility,
    pronouns: profile.pronouns ?? '',
    company: profile.company ?? '',
    university: profile.university ?? '',
    location: profile.location ?? '',
    displayLocalTime: profile.displayLocalTime ?? false,
    publicEmail: profile.publicEmail ?? '',
    website: profile.website ?? '',
    socialLinks: profile.socialLinks ?? [],
  }));
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [certificates, setCertificates] = useState<IssuedCertificate[]>([]);
  const [certificateTracks, setCertificateTracks] = useState<CertificateTrack[]>([]);
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { announce } = useUi();

  useEffect(() => {
    if (user) {
      fetchMyCertificates()
        .then((res) => {
          setCertificates(res.issued || []);
          setCertificateTracks(res.tracks || []);
        })
        .catch(() => {});
    }
  }, [user, solvedIds]);

  useEffect(() => {
    setDraft({
      displayName: profile.displayName,
      bio: profile.bio,
      avatarMode: profile.avatarMode,
      avatarColor: profile.avatarColor,
      avatarImage: profile.avatarImage,
      visibility: profile.visibility,
      pronouns: profile.pronouns ?? '',
      company: profile.company ?? '',
      university: profile.university ?? '',
      location: profile.location ?? '',
      displayLocalTime: profile.displayLocalTime ?? false,
      publicEmail: profile.publicEmail ?? '',
      website: profile.website ?? '',
      socialLinks: profile.socialLinks ?? [],
    });
  }, [profile]);

  useEffect(() => {
    if (!isEditModalOpen) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDiscard();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isEditModalOpen, profile]);

  const currentStreak = useMemo(() => getCurrentStreak(activityLog), [activityLog]);
  const bestStreak = useMemo(() => getBestStreak(activityLog), [activityLog]);
  const practiceSeconds = useMemo(
    () => activityLog.reduce((total, event) => total + (event.durationSeconds ?? 0), 0),
    [activityLog],
  );
  const difficultyStats = useMemo(
    () => buildDifficultyStats(problems, solvedIds, activityLog, submissions),
    [problems, solvedIds, activityLog, submissions],
  );
  const weeklySummary = useMemo(
    () => buildPeriodSummary(problems, solvedIds, activityLog, submissions, 'week'),
    [problems, solvedIds, activityLog, submissions],
  );
  const monthlySummary = useMemo(
    () => buildPeriodSummary(problems, solvedIds, activityLog, submissions, 'month'),
    [problems, solvedIds, activityLog, submissions],
  );
  const topTopics = useMemo(
    () => buildTopicMastery(problems, solvedIds, activityLog, submissions)
      .filter((item) => item.solved > 0)
      .slice(0, 4),
    [problems, solvedIds, activityLog, submissions],
  );
  const achievements = useMemo(
    () => buildMilestoneAchievements({
      problems,
      solvedIds,
      activityLog,
      submissions,
      dailyCompletions,
      dailyChallengeByDate,
      currentStreak,
      bestStreak,
    }),
    [problems, solvedIds, activityLog, submissions, dailyCompletions, dailyChallengeByDate, currentStreak, bestStreak],
  );
  const unlockedAchievements = achievements.filter((item) => item.unlocked).length;
  const completedDailyCount = useMemo(
    () => countDailyCompletions(dailyCompletions, dailyChallengeByDate),
    [dailyCompletions, dailyChallengeByDate],
  );

  const profilePreset = getAvatarColorPreset(profile.avatarColor);
  const profileDisplayName = profile.displayName.trim() || 'PrismCode Learner';
  const profileBio = profile.bio.trim();

  const userHandle = useMemo(() => {
    const base = profile.displayName || user?.name || 'student';
    return base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }, [profile.displayName, user?.name]);

  const profileShareUrl = `${window.location.origin}/u/${userHandle}`;
  const linkedInPostUrl = getLinkedInSharePostUrl(profileShareUrl);

  const copyPublicLink = () => {
    const url = `${window.location.origin}/u/${userHandle}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedPublicLink(true);
      announce('Public profile link copied to clipboard');
      setTimeout(() => setCopiedPublicLink(false), 2000);
    });
  };

  const verifiedBadges: VerifiedBadge[] = useMemo(() => {
    return achievements.map((a) => {
      let tier: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' = 'bronze';
      if (a.id.includes('century') || a.id.includes('hard-veteran') || a.id.includes('month-streak')) {
        tier = 'diamond';
      } else if (a.id.includes('fifty') || a.id.includes('hard') || a.id.includes('medium-specialist')) {
        tier = 'gold';
      } else if (a.id.includes('twenty-five') || a.id.includes('medium') || a.id.includes('week-streak')) {
        tier = 'silver';
      }

      return {
        id: a.id,
        title: a.title,
        description: a.description,
        category: a.category as any,
        tier,
        unlocked: a.unlocked,
        progress: a.progress,
        target: a.target,
        progressLabel: a.progressLabel,
        verificationHash: `PRISM-BDG-${a.id.toUpperCase().slice(0, 8)}`,
      };
    });
  }, [achievements]);

  const imageUrlTrimmed = draft.avatarImage.trim();
  const hasInvalidImageUrl = draft.avatarMode === 'image' && imageUrlTrimmed.length > 0 && !isSafeAvatarImageUrl(imageUrlTrimmed);

  function openEditModal() {
    setDraft({
      displayName: profile.displayName,
      bio: profile.bio,
      avatarMode: profile.avatarMode,
      avatarColor: profile.avatarColor,
      avatarImage: profile.avatarImage,
      visibility: profile.visibility,
      pronouns: profile.pronouns ?? '',
      company: profile.company ?? '',
      university: profile.university ?? '',
      location: profile.location ?? '',
      displayLocalTime: profile.displayLocalTime ?? false,
      publicEmail: profile.publicEmail ?? '',
      website: profile.website ?? '',
      socialLinks: profile.socialLinks ? [...profile.socialLinks] : [],
    });
    setFormError(null);
    setUploadError(null);
    setIsEditModalOpen(true);
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setUploadError(null);

    const cleanedName = draft.displayName.trim();
    if (!cleanedName) {
      setFormError('Display name is required.');
      return;
    }
    if (draft.avatarMode === 'image' && imageUrlTrimmed && !isSafeAvatarImageUrl(imageUrlTrimmed)) {
      setFormError('Avatar image must be a valid http(s) URL or uploaded image file.');
      return;
    }

    const effectiveMode: AvatarMode = draft.avatarMode === 'image' && imageUrlTrimmed ? 'image' : 'initials';

    updateProfile({
      displayName: cleanedName.slice(0, MAX_DISPLAY_NAME_LENGTH),
      bio: draft.bio.trim().slice(0, MAX_BIO_LENGTH),
      avatarMode: effectiveMode,
      avatarColor: draft.avatarColor,
      avatarImage: effectiveMode === 'image' ? imageUrlTrimmed : '',
      visibility: draft.visibility,
      pronouns: draft.pronouns.trim().slice(0, 40),
      company: draft.company.trim().slice(0, 80),
      university: draft.university.trim().slice(0, 80),
      location: draft.location.trim().slice(0, 80),
      displayLocalTime: draft.displayLocalTime,
      publicEmail: draft.publicEmail.trim().slice(0, 100),
      website: draft.website.trim().slice(0, 120),
      socialLinks: draft.socialLinks.map((s) => s.trim()).filter(Boolean).slice(0, 4),
    });
    setSavedNotice('Profile saved locally in this browser.');
    announce('Profile saved locally');
    setIsEditModalOpen(false);
  }

  function handleDiscard() {
    setDraft({
      displayName: profile.displayName,
      bio: profile.bio,
      avatarMode: profile.avatarMode,
      avatarColor: profile.avatarColor,
      avatarImage: profile.avatarImage,
      visibility: profile.visibility,
      pronouns: profile.pronouns ?? '',
      company: profile.company ?? '',
      university: profile.university ?? '',
      location: profile.location ?? '',
      displayLocalTime: profile.displayLocalTime ?? false,
      publicEmail: profile.publicEmail ?? '',
      website: profile.website ?? '',
      socialLinks: profile.socialLinks ? [...profile.socialLinks] : [],
    });
    setFormError(null);
    setUploadError(null);
    setIsEditModalOpen(false);
  }

  function handleReset() {
    resetProfile();
    setConfirmResetOpen(false);
    setFormError(null);
    setUploadError(null);
    setSavedNotice('Profile reset to browser defaults.');
    announce('Profile reset to defaults');
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadError(null);
    setFormError(null);
    try {
      const dataUrl = await compressAvatarFile(file);
      setDraft((prev) => ({
        ...prev,
        avatarMode: 'image',
        avatarImage: dataUrl,
      }));
      setSavedNotice(null);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Could not process image.');
    }
  }

  return (
    <div className="space-y-8">
      {/* Success Notification Alert */}
      {savedNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300" role="status">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} strokeWidth={1.5} /> {savedNotice}
          </div>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="text-emerald-700/70 hover:text-emerald-700 dark:text-emerald-300/70 dark:hover:text-emerald-300 transition-colors"
            aria-label="Dismiss alert"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Profile Header & Identity */}
      <section className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-8 border-b" style={{ borderColor: 'var(--ca-border)' }}>
        <div className="flex flex-col sm:flex-row items-start gap-5">
          <ProfileAvatar
            displayName={profileDisplayName}
            avatarMode={profile.avatarMode}
            avatarColor={profile.avatarColor}
            avatarImage={profile.avatarImage}
            size="xl"
            className="h-20 w-20 sm:h-24 sm:w-24 ring-1 ring-[var(--ca-border)] shrink-0"
          />

          <div className="space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-primary">
                {profileDisplayName}
              </h1>
              {profile.pronouns && (
                <span className="rounded-md border px-2 py-0.5 text-xs font-medium text-muted" style={{ borderColor: 'var(--ca-border)' }}>
                  {profile.pronouns}
                </span>
              )}
              {privacySettings.profileVisibility === 'private' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  <Lock size={12} strokeWidth={1.5} /> Private mode
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{user?.email ? `${user.email} · ${user.role === 'admin' ? 'Administrator' : 'Member'}` : 'Signed-in developer account'}</span>
              {user && (
                user.email_verified ? (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                    <CheckCircle2 size={12} strokeWidth={1.5} /> Verified
                  </span>
                ) : (
                  <Link
                    to="/verify-email"
                    className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20 hover:bg-amber-500/20 transition-colors"
                    title="Click to verify your email"
                  >
                    <Clock size={12} strokeWidth={1.5} /> Unverified (verify)
                  </Link>
                )
              )}
            </div>

            {profileBio && (
              <p className="max-w-2xl text-xs sm:text-sm leading-relaxed text-muted pt-1">
                {profileBio}
              </p>
            )}

            {/* Metadata Tags */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-muted">
              {profile.company && (
                <span className="inline-flex items-center gap-1.5">
                  <Building size={14} className="text-muted shrink-0" />
                  <span className="font-medium text-primary">{profile.company}</span>
                </span>
              )}
              {profile.university && (
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap size={15} className="text-muted shrink-0" />
                  <span className="font-medium text-primary">{profile.university}</span>
                </span>
              )}
              {profile.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} className="text-muted shrink-0" />
                  <span>{profile.location}</span>
                  {profile.displayLocalTime && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted ml-0.5">
                      <Clock size={12} />
                      {new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} local
                    </span>
                  )}
                </span>
              )}
              {profile.publicEmail && (
                <a
                  href={`mailto:${profile.publicEmail}`}
                  className="inline-flex items-center gap-1.5 hover:text-primary transition-colors"
                >
                  <Mail size={14} strokeWidth={1.5} className="text-muted shrink-0" />
                  <span>{profile.publicEmail}</span>
                </a>
              )}
              {profile.website && (
                <a
                  href={profile.website.startsWith('http') ? profile.website : `https://${profile.website}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 themed-link font-medium hover:underline"
                >
                  <Link2 size={14} strokeWidth={1.5} className="shrink-0" />
                  <span>{profile.website.replace(/^https?:\/\//i, '').replace(/\/$/, '')}</span>
                  <ExternalLink size={12} strokeWidth={1.5} />
                </a>
              )}
            </div>

            {/* Social accounts */}
            {profile.socialLinks && profile.socialLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {profile.socialLinks.map((link, idx) => {
                  const cleanUrl = link.startsWith('http') ? link : `https://${link}`;
                  const label = link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
                  return (
                    <a
                      key={idx}
                      href={cleanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:border-[var(--ca-accent-solid)]"
                      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                    >
                      <Link2 size={12} strokeWidth={1.5} className="text-muted" />
                      <span className="truncate max-w-[180px]">{label}</span>
                      <ExternalLink size={12} strokeWidth={1.5} className="text-muted" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
          <button
            type="button"
            onClick={() => window.open(linkedInPostUrl, '_blank', 'noopener,noreferrer')}
            className="btn-secondary py-2 px-3 text-xs font-medium gap-1.5"
            title="Share profile on LinkedIn"
          >
            <Linkedin size={14} strokeWidth={1.5} className="text-muted" /> Share on LinkedIn
          </button>

          <button
            type="button"
            onClick={copyPublicLink}
            className="btn-secondary py-2 px-3 text-xs font-medium gap-1.5"
            title="Copy link to public profile"
          >
            {copiedPublicLink ? <Check size={14} strokeWidth={1.5} className="text-emerald-500" /> : <Copy size={14} strokeWidth={1.5} />}
            {copiedPublicLink ? 'Link copied' : 'Public profile'}
          </button>

          <Link
            to={`/u/${userHandle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary py-2 px-2.5 text-xs font-medium gap-1"
            title="Preview public profile in new tab"
          >
            <ExternalLink size={14} strokeWidth={1.5} />
          </Link>

          <button
            type="button"
            onClick={() => setIsClaimModalOpen(true)}
            className="btn-primary py-2 px-3 text-xs font-medium gap-1.5"
          >
            <Award size={14} strokeWidth={1.5} /> Claim certificate
          </button>

          <button
            type="button"
            onClick={openEditModal}
            className="btn-secondary py-2 px-3 text-xs font-medium gap-1.5"
          >
            <Pencil size={14} strokeWidth={1.5} /> Edit profile
          </button>
        </div>
      </section>

      {/* Sections */}
      <div className="space-y-8">
        {/* Section 1: Overview & Milestones */}
        <section aria-labelledby="profile-stats-title" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h2 id="profile-stats-title" className="section-title">
                Overview &amp; milestones
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Key practice achievements, solving streak, and cumulative time
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
              <p className="text-xs font-medium text-muted">Marked solved</p>
              <p className="mt-2 text-2xl font-medium text-primary tabular-nums">
                {difficultyStats.totalSolved}
                <span className="text-xs font-medium text-muted">/{difficultyStats.totalProblems}</span>
              </p>
              <p className="mt-1 text-xs text-muted">Local library problems</p>
            </div>

            <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
              <p className="text-xs font-medium text-muted">Active streak</p>
              <p className="mt-2 text-2xl font-medium text-primary tabular-nums">
                {currentStreak}d
              </p>
              <p className="mt-1 text-xs text-muted">Personal best: {bestStreak}d</p>
            </div>

            <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
              <p className="text-xs font-medium text-muted">Practice time</p>
              <p className="mt-2 text-2xl font-medium text-primary tabular-nums">
                {formatDuration(practiceSeconds)}
              </p>
              <p className="mt-1 text-xs text-muted">{completedDailyCount} daily {completedDailyCount === 1 ? 'challenge' : 'challenges'}</p>
            </div>

            <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
              <p className="text-xs font-medium text-muted">Achievements</p>
              <p className="mt-2 text-2xl font-medium text-primary tabular-nums">
                {unlockedAchievements}
                <span className="text-xs font-medium text-muted">/{achievements.length}</span>
              </p>
              <p className="mt-1 text-xs text-muted">Badges unlocked</p>
            </div>
          </div>
        </section>

        {/* Section 2: Difficulty Distribution */}
        <section aria-labelledby="profile-difficulty-title" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h2 id="profile-difficulty-title" className="section-title">
                Difficulty distribution
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Progress tracking across algorithmic difficulty tiers
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-muted tabular-nums">
              {difficultyStats.overallPct}% complete
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {difficultyStats.items.map((tier) => {
              const colors = {
                Easy: 'text-emerald-600 dark:text-emerald-400',
                Medium: 'text-amber-600 dark:text-amber-400',
                Hard: 'text-rose-600 dark:text-rose-400',
              }[tier.difficulty];

              return (
                <div key={tier.difficulty} className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
                  <p className={`text-xs font-medium ${colors}`}>
                    {tier.difficulty}
                  </p>
                  <p className="mt-1.5 text-xl font-medium text-primary tabular-nums">
                    {tier.solved} <span className="text-xs font-medium text-muted">/ {tier.total}</span>
                  </p>
                  <div className="w-full rounded-full h-1.5 mt-2.5 overflow-hidden" style={{ background: 'var(--ca-surface-muted)' }}>
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${tier.total ? Math.round((tier.solved / tier.total) * 100) : 0}%`,
                        background: 'var(--ca-accent-solid)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 3: Recent Practice Activity */}
        <section aria-labelledby="profile-activity-title" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h2 id="profile-activity-title" className="section-title">
                Recent practice activity
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Latest coding sessions and problem completion history
              </p>
            </div>

            <Link to="/progress" className="text-xs font-medium themed-link hover:underline inline-flex items-center gap-1">
              <span>View full analytics</span> <ArrowRight size={14} strokeWidth={1.5} />
            </Link>
          </div>

          <div className="space-y-1">
            {activityLog.length > 0 ? (
              activityLog.slice(0, 5).map((event) => {
                const solved = event.type === 'solved';
                return (
                  <div
                    key={event.id}
                    className="group flex items-center justify-between gap-4 px-4 py-3 rounded-xl transition-colors hover:bg-[var(--ca-surface-muted)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                        solved ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-muted'
                      }`}>
                        {solved ? <CheckCircle2 size={14} strokeWidth={1.5} /> : <Code2 size={14} strokeWidth={1.5} />}
                      </span>
                      <span className="truncate font-medium text-sm text-primary">
                        {event.title}
                      </span>
                      <span className="text-xs text-muted hidden sm:inline">
                        {solved ? 'Solved' : 'Practiced'}
                      </span>
                    </div>

                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {event.durationSeconds ? `${formatSolveTime(event.durationSeconds)} · ` : ''}
                      {formatActivityTime(event.timestamp)}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="p-4 rounded-xl border text-center text-xs text-muted" style={{ borderColor: 'var(--ca-border)' }}>
                No practice sessions recorded in this browser yet
              </div>
            )}
          </div>
        </section>

        {/* Section 4: Verified Badges & Official Certificates */}
        <section aria-labelledby="profile-credentials-title" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3">
            <div>
              <h2 id="profile-credentials-title" className="section-title">
                Verified badges &amp; official certificates
              </h2>
              <p className="text-xs text-muted mt-0.5">
                PrismCode verifiable credentials with a unique ID for LinkedIn or recruiter sharing
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsClaimModalOpen(true)}
              className="btn-secondary text-xs font-medium py-1.5 px-3 self-start sm:self-auto gap-1.5"
            >
              <Award size={14} strokeWidth={1.5} className="text-muted" />
              <span>Claim certificate</span>
            </button>
          </div>

          <div className="space-y-8">
            {/* Subsection 1: Issued Certificates */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-muted flex items-center gap-1.5">
                  <Award size={14} strokeWidth={1.5} className="text-muted" /> Official certificates ({certificates.length})
                </h3>
                <span className="text-xs text-muted">
                  Issuing authority: PrismCode
                </span>
              </div>

              {certificates.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {certificates.map((cert) => (
                    <CertificateCard key={cert.id} certificate={cert} />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed p-6 text-center" style={{ borderColor: 'var(--ca-border)' }}>
                  <Award size={20} strokeWidth={1.5} className="mx-auto text-muted" />
                  <h4 className="mt-3 text-sm font-medium text-primary">No certificates claimed yet</h4>
                  <p className="mt-1 text-xs text-muted max-w-md mx-auto">
                    Complete milestone challenges to earn official PrismCode certifications and share your verifiable credentials on LinkedIn.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsClaimModalOpen(true)}
                    className="mt-3 inline-flex items-center gap-1.5 btn-primary text-xs py-1.5 px-4"
                  >
                    <Award size={14} strokeWidth={1.5} /> View available tracks &amp; claim
                  </button>
                </div>
              )}
            </div>

            {/* Subsection 2: Verifiable Badges */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-muted flex items-center gap-1.5">
                  <ShieldCheck size={14} strokeWidth={1.5} className="text-muted" /> Verifiable milestone badges ({verifiedBadges.filter((b) => b.unlocked).length}/{verifiedBadges.length})
                </h3>
                <span className="text-xs text-muted">
                  Each badge carries a unique verification ID
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {verifiedBadges.map((badge) => (
                  <VerifiedBadgeCard
                    key={badge.id}
                    badge={badge}
                    profileUrl={profileShareUrl}
                    isOwner={true}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Profile Customization Window (Modal Dialog) */}
      {isEditModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ca-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-modal-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              handleDiscard();
            }
          }}
        >
          <div className="panel-card ca-modal-panel w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col rounded-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b p-5 sm:px-6" style={{ borderColor: 'var(--ca-border)' }}>
              <div className="flex items-center gap-3">
                <span className="settings-icon"><UserRound size={16} strokeWidth={1.5} /></span>
                <div>
                  <h3 id="edit-profile-modal-title" className="section-title text-base">Edit profile</h3>
                  <p className="mt-0.5 text-xs text-muted">Customize your avatar, display name, bio, and display preference</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDiscard}
                className="rounded-lg p-1.5 text-muted hover:bg-[var(--ca-surface-muted)] hover:text-primary transition-colors"
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            {/* Modal Body (Scrollable Form) */}
            <form id="edit-profile-form" onSubmit={handleSave} className="overflow-y-auto p-5 sm:p-6 space-y-6">
              {/* Avatar Editor + Live Avatar Preview */}
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-primary">Avatar</p>
                  <div className="inline-flex rounded-xl border p-0.5" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
                    {([
                      ['initials', 'Initials badge'],
                      ['image', 'Custom photo'],
                    ] as const).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({ ...prev, avatarMode: mode }));
                          setSavedNotice(null);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${draft.avatarMode === mode ? 'bg-[var(--ca-accent-solid)] text-[var(--ca-accent-text)]' : 'text-muted hover:text-primary'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
                  <ProfileAvatar
                    displayName={draft.displayName.trim() || 'PrismCode Learner'}
                    avatarMode={draft.avatarMode}
                    avatarColor={draft.avatarColor}
                    avatarImage={draft.avatarImage}
                    size="lg"
                    onImageErrorChange={setImageLoadError}
                  />

                  {draft.avatarMode === 'initials' ? (
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-primary">Badge accent color</p>
                      <p className="mt-0.5 text-xs text-muted">Automatically uses your display name initials</p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {AVATAR_COLOR_PRESETS.map((preset) => {
                          const active = draft.avatarColor === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setDraft((prev) => ({ ...prev, avatarColor: preset.id as AvatarColorId }));
                                setSavedNotice(null);
                              }}
                              aria-label={`Select ${preset.label} avatar color`}
                              aria-pressed={active}
                              title={preset.label}
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-white transition-opacity ${active ? 'ring-2 ring-offset-2 ring-[var(--ca-accent-solid)] dark:ring-offset-[var(--ca-surface)]' : 'opacity-80 hover:opacity-100'}`}
                              style={{ background: preset.gradient }}
                            >
                              {active && <Check size={13} strokeWidth={2} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <label className="block">
                        <span className="text-xs font-medium text-muted">Image URL (https://) or upload a local photo</span>
                        <input
                          type="url"
                          value={draft.avatarImage.startsWith('data:image/') ? '' : draft.avatarImage}
                          onChange={(e) => {
                            setDraft((prev) => ({ ...prev, avatarImage: e.target.value }));
                            setUploadError(null);
                            setSavedNotice(null);
                          }}
                          placeholder={draft.avatarImage.startsWith('data:image/') ? 'Local photo uploaded (paste URL to replace)' : 'https://your-avatar-url.png'}
                          className="form-input mt-1 py-2 text-xs"
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="btn-secondary py-1.5 text-xs"
                        >
                          <ImagePlus size={13} /> Upload photo
                        </button>
                        {draft.avatarImage && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraft((prev) => ({ ...prev, avatarImage: '', avatarMode: 'initials' }));
                              setUploadError(null);
                              setSavedNotice(null);
                            }}
                            className="btn-secondary py-1.5 text-xs text-rose-600 dark:text-rose-400"
                          >
                            <Trash2 size={13} /> Remove photo
                          </button>
                        )}
                      </div>
                      {hasInvalidImageUrl && (
                        <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300">
                          <AlertCircle size={13} /> Enter a valid http(s) image URL.
                        </p>
                      )}
                      {!hasInvalidImageUrl && imageLoadError && draft.avatarImage && (
                        <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300">
                          <AlertCircle size={13} /> That image URL could not be loaded. Showing initials fallback.
                        </p>
                      )}
                      {uploadError && (
                        <ErrorAlert
                          title="Photo upload failed"
                          message={uploadError}
                          onRetry={() => fileInputRef.current?.click()}
                          retryLabel="Choose another photo"
                          onDismiss={() => setUploadError(null)}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Display Name */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="modal-profile-display-name" className="text-xs font-medium text-primary">
                    Display name
                  </label>
                  <span className="text-xs text-muted tabular-nums">
                    {draft.displayName.length} / {MAX_DISPLAY_NAME_LENGTH}
                  </span>
                </div>
                <input
                  id="modal-profile-display-name"
                  type="text"
                  maxLength={MAX_DISPLAY_NAME_LENGTH}
                  value={draft.displayName}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, displayName: e.target.value }));
                    setFormError(null);
                    setSavedNotice(null);
                  }}
                  placeholder="e.g. Adrita Biswas"
                  className="form-input"
                />
              </div>

              {/* Short Bio */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="modal-profile-bio" className="text-xs font-medium text-primary">
                    Short bio
                  </label>
                  <span className="text-xs text-muted tabular-nums">
                    {draft.bio.length} / {MAX_BIO_LENGTH}
                  </span>
                </div>
                <textarea
                  id="modal-profile-bio"
                  rows={3}
                  maxLength={MAX_BIO_LENGTH}
                  value={draft.bio}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, bio: e.target.value }));
                    setSavedNotice(null);
                  }}
                  placeholder="Describe your coding journey, favorite topics, or interview prep goals."
                  className="form-input resize-none leading-6"
                />
                <p className="mt-1 text-xs text-muted">
                  You can @mention other users and organizations to link to them.
                </p>
              </div>

              {/* Pronouns */}
              <div>
                <label htmlFor="modal-profile-pronouns" className="text-xs font-medium text-primary">
                  Pronouns
                </label>
                <div className="mt-1.5 space-y-2">
                  <select
                    id="modal-profile-pronouns"
                    value={
                      !draft.pronouns
                        ? ''
                        : ['he/him', 'she/her', 'they/them', 'he/they', 'she/they'].includes(draft.pronouns)
                          ? draft.pronouns
                          : 'custom'
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'custom') {
                        setDraft((prev) => ({ ...prev, pronouns: 'custom' }));
                      } else {
                        setDraft((prev) => ({ ...prev, pronouns: val }));
                      }
                      setSavedNotice(null);
                    }}
                    className="form-input text-xs py-2"
                  >
                    <option value="">Don&apos;t specify</option>
                    <option value="he/him">he/him</option>
                    <option value="she/her">she/her</option>
                    <option value="they/them">they/them</option>
                    <option value="he/they">he/they</option>
                    <option value="she/they">she/they</option>
                    <option value="custom">Custom...</option>
                  </select>
                  {draft.pronouns !== '' &&
                    !['he/him', 'she/her', 'they/them', 'he/they', 'she/they'].includes(draft.pronouns) && (
                      <input
                        type="text"
                        value={draft.pronouns === 'custom' ? '' : draft.pronouns}
                        onChange={(e) => setDraft((prev) => ({ ...prev, pronouns: e.target.value }))}
                        placeholder="Enter your custom pronouns"
                        className="form-input text-xs py-1.5"
                      />
                    )}
                </div>
              </div>

              {/* Affiliation: Company AND University / College */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="modal-profile-company" className="text-xs font-medium text-primary flex items-center gap-1.5">
                    <Building size={14} className="text-muted" /> Company / Organization
                  </label>
                  <input
                    id="modal-profile-company"
                    type="text"
                    value={draft.company}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, company: e.target.value }));
                      setSavedNotice(null);
                    }}
                    placeholder="Company name"
                    className="form-input mt-1.5 text-xs py-2"
                  />
                </div>
                <div>
                  <label htmlFor="modal-profile-university" className="text-xs font-medium text-primary flex items-center gap-1.5">
                    <GraduationCap size={15} className="text-muted" /> University / College name
                  </label>
                  <input
                    id="modal-profile-university"
                    type="text"
                    value={draft.university}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, university: e.target.value }));
                      setSavedNotice(null);
                    }}
                    placeholder="College or university (if not with company)"
                    className="form-input mt-1.5 text-xs py-2"
                  />
                </div>
              </div>

              {/* Location & Local Time */}
              <div className="space-y-2">
                <label htmlFor="modal-profile-location" className="text-xs font-medium text-primary flex items-center gap-1.5">
                  <MapPin size={14} className="text-muted" /> Location
                </label>
                <input
                  id="modal-profile-location"
                  type="text"
                  value={draft.location}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, location: e.target.value }));
                    setSavedNotice(null);
                  }}
                  placeholder="e.g. Kolkata, India"
                  className="form-input text-xs py-2"
                />
                <label className="flex items-center gap-2 cursor-pointer pt-1 text-xs text-muted hover:text-primary">
                  <input
                    type="checkbox"
                    checked={draft.displayLocalTime}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, displayLocalTime: e.target.checked }));
                      setSavedNotice(null);
                    }}
                    className="rounded-sm border-[var(--ca-border)] accent-[var(--ca-accent-solid)]"
                  />
                  <Clock size={13} />
                  <span>Display current local time</span>
                </label>
              </div>

              {/* Public Email */}
              <div>
                <label htmlFor="modal-profile-email" className="text-xs font-medium text-primary flex items-center gap-1.5">
                  <Mail size={14} className="text-muted" /> Public email
                </label>
                <input
                  id="modal-profile-email"
                  type="email"
                  value={draft.publicEmail}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, publicEmail: e.target.value }));
                    setSavedNotice(null);
                  }}
                  placeholder="developer@example.com"
                  className="form-input mt-1.5 text-xs py-2"
                />
              </div>

              {/* Website */}
              <div>
                <label htmlFor="modal-profile-website" className="text-xs font-medium text-primary flex items-center gap-1.5">
                  <Link2 size={14} className="text-muted" /> Website
                </label>
                <input
                  id="modal-profile-website"
                  type="text"
                  value={draft.website}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, website: e.target.value }));
                    setSavedNotice(null);
                  }}
                  placeholder="Website"
                  className="form-input mt-1.5 text-xs py-2"
                />
              </div>

              {/* Social Accounts (up to 4) */}
              <div>
                <div className="mb-1.5">
                  <p className="text-xs font-medium text-primary flex items-center gap-1.5">
                    <Link2 size={14} className="text-muted" /> Social accounts
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Add up to 4 links to your social profiles (e.g. GitHub, LinkedIn, Twitter/X).
                  </p>
                </div>
                <div className="space-y-2">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="relative flex items-center">
                      <span className="absolute left-3 text-muted">
                        <Link2 size={13} />
                      </span>
                      <input
                        type="text"
                        value={draft.socialLinks[idx] ?? ''}
                        onChange={(e) => {
                          const updated = [...draft.socialLinks];
                          updated[idx] = e.target.value;
                          setDraft((prev) => ({ ...prev, socialLinks: updated }));
                          setSavedNotice(null);
                        }}
                        placeholder={`Link to social profile ${idx + 1}`}
                        className="form-input pl-9 text-xs py-2"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Display Preference */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-primary">Display preference</p>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Profile display preference">
                  {([
                    {
                      value: 'public' as ProfileVisibility,
                      title: 'Public display',
                      desc: 'Show bio, streaks, and activity on your profile.',
                      icon: Globe,
                    },
                    {
                      value: 'private' as ProfileVisibility,
                      title: 'Private display',
                      desc: 'Hide bio, streaks, and stats from visitor preview.',
                      icon: EyeOff,
                    },
                  ]).map((option) => {
                    const Icon = option.icon;
                    const active = draft.visibility === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setDraft((prev) => ({ ...prev, visibility: option.value }));
                          setSavedNotice(null);
                        }}
                        className={`rounded-xl border p-4 text-left transition-colors ${active ? 'border-[var(--ca-accent-solid)] bg-[color-mix(in_srgb,var(--ca-accent-solid)_8%,var(--ca-surface))]' : 'hover:border-[var(--ca-text-muted)]'}`}
                        style={active ? undefined : { borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                            <Icon size={14} className={active ? 'themed-link' : 'text-muted'} />
                            {option.title}
                          </span>
                          {active && <Check size={14} className="themed-link" />}
                        </div>
                        <p className="mt-1.5 text-xs leading-4 text-muted">{option.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <ErrorAlert
                  title="Could not save profile"
                  message={formError}
                  onDismiss={() => setFormError(null)}
                />
              )}
            </form>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 sm:px-6" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="btn-secondary text-xs"
              >
                <RotateCcw size={13} /> Reset to defaults
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="edit-profile-form"
                  className="btn-primary text-xs"
                >
                  <Save size={14} /> Save changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Reset */}
      <ConfirmDialog
        open={confirmResetOpen}
        tone="warning"
        title="Reset profile to defaults?"
        description="This clears your custom display name, short bio, avatar photo, and display preference saved in this browser."
        confirmLabel="Reset profile"
        cancelLabel="Cancel"
        onConfirm={handleReset}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Claim Certificate Modal */}
      <ClaimCertificateModal
        tracks={certificateTracks}
        issued={certificates}
        isOpen={isClaimModalOpen}
        onClose={() => setIsClaimModalOpen(false)}
        onCertificateClaimed={(newCert: IssuedCertificate) => {
          setCertificates((prev) => [newCert, ...prev]);
        }}
      />
    </div>
  );
}
