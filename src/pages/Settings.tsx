import React from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  Building,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Globe,
  EyeOff,
  Mail,
  MapPin,
  Moon,
  Share2,
  Sliders,
  Sun,
  Target,
  UserCheck,
  KeyRound,
  LogOut,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { fontOptions } from '../data/fonts';
import { getPalette, themePalettes } from '../data/themes';
import { LiveCoachVoicePicker } from '../components/ai/LiveCoachVoicePicker';
import HubHeader from '../components/ui/HubHeader';

function PrivacyToggle({
  label,
  description,
  checked,
  onChange,
  icon: Icon,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon?: LucideIcon;
}) {
  return (
    <div
      className="group flex items-start justify-between gap-4 p-4 rounded-xl border transition-colors hover:bg-[var(--ca-surface-muted)]"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      <div className="flex items-start gap-3 min-w-0">
        {Icon && (
          <span
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted border"
            style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
          >
            <Icon size={14} />
          </span>
        )}
        <div>
          <p className="text-xs font-medium text-primary">{label}</p>
          <p className="mt-0.5 text-xs text-muted leading-relaxed">{description}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="apple-switch"
      >
        <span className="apple-switch-thumb" />
      </button>
    </div>
  );
}

export default function Settings() {
  const { user, signOut } = useAuth();
  const {
    theme,
    setTheme,
    blueLightFilter,
    setBlueLightFilter,
    screenWarmth,
    setScreenWarmth,
    palette,
    setPalette,
    fontFamily,
    setFontFamily,
    fontSize,
    setFontSize,
    privacySettings,
    updatePrivacySettings,
    adaptiveMasteryPlan,
    updateAdaptiveMasteryPlan,
  } = useApp();

  const isPrivate = privacySettings.profileVisibility === 'private';
  const paletteTypography = getPalette(palette).typography;

  return (
    <div className="page-content mx-auto max-w-4xl px-4 py-4 sm:px-6 space-y-12">
      <HubHeader
        kicker="Preferences & identity"
        title="Settings & Preferences"
        description="Manage your workspace appearance, privacy controls, and account authentication."
      />

      <div className="space-y-14 sm:space-y-16">
        <LiveCoachVoicePicker />
        {/* Topic: Appearance */}
        <section aria-labelledby="settings-appearance-title">
          <h2
            id="settings-appearance-title"
            className="text-xl sm:text-2xl font-semibold text-primary tracking-tight mb-6"
          >
            Appearance
          </h2>

          <div>
            <div
              className="flex items-center justify-between p-4 rounded-xl border transition-colors"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg border text-muted"
                  style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                >
                  {theme === 'dark' ? (
                    <Moon size={16} style={{ color: 'var(--ca-accent-solid)' }} />
                  ) : (
                    <Sun size={16} className="text-amber-500" />
                  )}
                </span>
                <div>
                  <p className="text-xs font-medium text-primary">Dark mode</p>
                  <p className="text-xs text-muted leading-relaxed">
                    {theme === 'dark'
                      ? 'Dark theme is active across the interface.'
                      : 'Light theme is active across the interface.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label="Toggle dark mode"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="apple-switch"
              >
                <span className="apple-switch-thumb" />
              </button>
            </div>

            <div className="mt-3">
              <PrivacyToggle
                label="Blue light filter"
                description="Warm the colors across PrismCode."
                checked={blueLightFilter}
                onChange={setBlueLightFilter}
                icon={Sun}
              />
              {blueLightFilter && (
                <div className="mt-3 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4">
                  <label htmlFor="screen-warmth" className="flex justify-between gap-4 text-xs font-medium text-primary">
                    Screen warmth <span className="tabular-nums text-muted">{screenWarmth}%</span>
                  </label>
                  <input
                    id="screen-warmth"
                    type="range"
                    min={0}
                    max={100}
                    value={screenWarmth}
                    aria-valuetext={`${screenWarmth}% warmth`}
                    onChange={event => setScreenWarmth(event.currentTarget.valueAsNumber)}
                    className="mt-3 w-full accent-[var(--ca-accent-solid)]"
                  />
                </div>
              )}
            </div>

            {/* Small Theme Options */}
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {themePalettes.map((item) => {
                const selected = palette === item.id;
                const isDark = theme === 'dark';
                const panelBg = isDark ? (item.darkSurface ?? item.colors[0]) : item.colors[0];
                const accentBg = isDark ? (item.darkColors?.[3] ?? item.primary) : item.primary;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPalette(item.id)}
                    aria-pressed={selected}
                    title={`${item.name} — ${item.description}`}
                    className={`apple-press flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'text-primary'
                        : 'hover:bg-[var(--ca-surface-muted)] text-muted hover:text-primary'
                    }`}
                    style={
                      selected
                        ? {
                            borderColor: 'var(--ca-accent-solid)',
                            backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 8%, var(--ca-surface))',
                            boxShadow: '0 0 0 1px color-mix(in srgb, var(--ca-accent-solid) 20%, transparent)',
                          }
                        : { borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }
                    }
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="relative flex h-3 w-3 shrink-0 overflow-hidden rounded-full border border-black/15 dark:border-white/20"
                        style={{ background: panelBg }}
                        aria-hidden="true"
                      >
                        <span
                          className="absolute inset-y-0 right-0 w-1/2"
                          style={{ background: accentBg }}
                        />
                      </span>
                      <span className="truncate text-xs font-medium">
                        {item.name}
                      </span>
                    </div>
                    {selected && (
                      <Check size={11} className="shrink-0" style={{ color: 'var(--ca-accent-solid)' }} strokeWidth={2.5} />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Font Size Selection */}
            <div className="mt-8 pt-6 border-t" style={{ borderColor: 'var(--ca-border)' }}>
              <div className="mb-3">
                <p className="text-xs font-medium text-primary">Font size</p>
                <p className="text-xs text-muted leading-relaxed">
                  Adjust the text scale across the entire interface.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'compact' as const,
                    name: 'Compact',
                    scale: '14px',
                    description: 'Higher information density, ideal for small screens.',
                    sampleClass: 'text-xs',
                  },
                  {
                    id: 'standard' as const,
                    name: 'Standard',
                    scale: '16px',
                    description: 'Balanced readability and spacing across all devices.',
                    sampleClass: 'text-sm',
                  },
                  {
                    id: 'large' as const,
                    name: 'Large',
                    scale: '18px',
                    description: 'Comfortable reading with relaxed, expansive text.',
                    sampleClass: 'text-base',
                  },
                ].map((item) => {
                  const selected = fontSize === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFontSize(item.id)}
                      aria-pressed={selected}
                      className={`apple-press flex flex-col justify-between p-4 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'text-primary'
                          : 'hover:bg-[var(--ca-surface-muted)] text-muted hover:text-primary'
                      }`}
                      style={
                        selected
                          ? {
                              borderColor: 'var(--ca-accent-solid)',
                              backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 8%, var(--ca-surface))',
                              boxShadow: '0 0 0 1px color-mix(in srgb, var(--ca-accent-solid) 20%, transparent)',
                            }
                          : { borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }
                      }
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-primary">
                            {item.name}
                          </span>
                          <span
                            className="font-mono text-xs text-muted font-medium px-1.5 py-0.5 rounded-md tabular-nums"
                            style={{ backgroundColor: 'var(--ca-surface-muted)' }}
                          >
                            {item.scale}
                          </span>
                        </div>
                        {selected && (
                          <Check
                            size={12}
                            className="shrink-0"
                            style={{ color: 'var(--ca-accent-solid)' }}
                            strokeWidth={2.5}
                          />
                        )}
                      </div>
                      <p className={`mt-2 font-medium text-primary ${item.sampleClass}`}>
                        The quick brown fox
                      </p>
                      <span className="mt-2 text-xs text-muted/70 block">
                        {item.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typography Selection */}
            <div className="mt-8 pt-6 border-t" style={{ borderColor: 'var(--ca-border)' }}>
              <div className="mb-3">
                <p className="text-xs font-medium text-primary">Typography</p>
                <p className="text-xs text-muted leading-relaxed">
                  {paletteTypography ? 'Nova uses a separate typeface for body text and headings.' : 'Choose a typeface for the interface, content, and controls.'}
                </p>
              </div>

              {paletteTypography ? (
                <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="panel-card px-3 py-2.5">
                    <dt className="text-xs text-muted">Body text</dt>
                    <dd className="text-base font-medium text-primary" style={{ fontFamily: paletteTypography.body }}>DM Sans</dd>
                  </div>
                  <div className="panel-card px-3 py-2.5">
                    <dt className="text-xs text-muted">Headings</dt>
                    <dd className="text-base font-medium text-primary" style={{ fontFamily: paletteTypography.headings }}>Lora</dd>
                  </div>
                </dl>
              ) : <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {fontOptions.map((item) => {
                  const selected = fontFamily === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFontFamily(item.id)}
                      aria-pressed={selected}
                      className={`apple-press flex flex-col justify-between p-4 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'text-primary'
                          : 'hover:bg-[var(--ca-surface-muted)] text-muted hover:text-primary'
                      }`}
                      style={
                        selected
                          ? {
                              borderColor: 'var(--ca-accent-solid)',
                              backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 8%, var(--ca-surface))',
                              boxShadow: '0 0 0 1px color-mix(in srgb, var(--ca-accent-solid) 20%, transparent)',
                            }
                          : { borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }
                      }
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className="text-base font-medium text-primary truncate"
                          style={{ fontFamily: item.fontFamily }}
                        >
                          {item.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-xs font-medium text-muted px-1.5 py-0.5 rounded-md"
                            style={{ backgroundColor: 'var(--ca-surface-muted)' }}
                          >
                            {item.category}
                          </span>
                          {selected && (
                            <Check
                              size={12}
                              className="shrink-0"
                              style={{ color: 'var(--ca-accent-solid)' }}
                              strokeWidth={2.5}
                            />
                          )}
                        </div>
                      </div>
                      <p
                        className="mt-2 text-xs text-muted/90 truncate w-full"
                        style={{ fontFamily: item.fontFamily }}
                      >
                        {item.previewSample}
                      </p>
                      <span className="mt-2 text-xs text-muted/60 block">
                        {item.description}
                      </span>
                    </button>
                  );
                })}
              </div>}
            </div>
          </div>
        </section>

        {/* Topic: Privacy & Visibility */}
        <section aria-labelledby="settings-privacy-title">
          <h2
            id="settings-privacy-title"
            className="text-xl sm:text-2xl font-semibold text-primary tracking-tight mb-6"
          >
            Privacy & Visibility
          </h2>

          <div className="space-y-6">
            {/* Simple Toggle for Private / Public Profile */}
            <div
              className="flex items-center justify-between p-4 rounded-xl border transition-colors"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg border text-muted"
                  style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                >
                  {isPrivate ? (
                    <EyeOff size={16} className="text-muted" />
                  ) : (
                    <Globe size={16} className="text-emerald-500" />
                  )}
                </span>
                <div>
                  <p className="text-xs font-medium text-primary">Private profile</p>
                  <p className="text-xs text-muted leading-relaxed">
                    {isPrivate
                      ? 'Hidden from search and other users across the platform.'
                      : 'Discoverable in search; other users can view permitted details.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isPrivate}
                aria-label="Toggle private profile"
                onClick={() =>
                  updatePrivacySettings({
                    profileVisibility: isPrivate ? 'public' : 'private',
                  })
                }
                className="apple-switch"
              >
                <span className="apple-switch-thumb" />
              </button>
            </div>

            {/* Granular Visibility Settings (shown only when public) */}
            {!isPrivate && (
              <div>
                <p className="text-xs font-semibold text-primary mb-3">Section visibility controls</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PrivacyToggle
                    label="Email address"
                    description="Show your public contact email on your profile."
                    checked={privacySettings.showEmail}
                    onChange={(checked) => updatePrivacySettings({ showEmail: checked })}
                    icon={Mail}
                  />
                  <PrivacyToggle
                    label="Affiliation (Company / University)"
                    description="Show your company, organization, or university."
                    checked={privacySettings.showAffiliation}
                    onChange={(checked) => updatePrivacySettings({ showAffiliation: checked })}
                    icon={Building}
                  />
                  <PrivacyToggle
                    label="Location & local time"
                    description="Display your city/country and current local time indicator."
                    checked={privacySettings.showLocation}
                    onChange={(checked) => updatePrivacySettings({ showLocation: checked })}
                    icon={MapPin}
                  />
                  <PrivacyToggle
                    label="Websites & social profiles"
                    description="Display your portfolio website and linked social profile URLs."
                    checked={privacySettings.showSocials}
                    onChange={(checked) => updatePrivacySettings({ showSocials: checked })}
                    icon={Share2}
                  />
                  <PrivacyToggle
                    label="1-Year activity heatmap & streaks"
                    description="Show your contribution heatmap and active streak badges."
                    checked={privacySettings.showHeatmap}
                    onChange={(checked) => updatePrivacySettings({ showHeatmap: checked })}
                    icon={Activity}
                  />
                  <PrivacyToggle
                    label="Solved problems & analytics"
                    description="Show count of solved problems and difficulty breakdown."
                    checked={privacySettings.showSolvedProblems}
                    onChange={(checked) => updatePrivacySettings({ showSolvedProblems: checked })}
                    icon={UserCheck}
                  />
                  <PrivacyToggle
                    label="Milestone badges & achievements"
                    description="Display unlocked milestone trophies and achievements."
                    checked={privacySettings.showAchievements}
                    onChange={(checked) => updatePrivacySettings({ showAchievements: checked })}
                    icon={Award}
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Topic: Adaptive Mastery & YearPlanner Integration */}
        <section aria-labelledby="settings-adaptive-title" className="space-y-6">
          <div>
            <div className="flex items-center gap-2.5">
              <h2
                id="settings-adaptive-title"
                className="text-xl sm:text-2xl font-semibold text-primary tracking-tight"
              >
                Adaptive Preparation &amp; YearPlanner
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-500 border border-amber-500/20">
                <Target size={11} /> Smart Pacing
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-muted leading-relaxed">
              Connect your YearPlanner timeline with the 25 Mastery blueprints to turn your schedule into an adaptive curriculum like &ldquo;Placements in 45 days, here&apos;s today&apos;s set&rdquo;.
            </p>
          </div>

          <div
            className="p-5 rounded-xl border transition-colors space-y-6"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
          >
            {/* Master Toggle Card */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                    color: 'var(--ca-accent-solid)',
                    borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                  }}
                >
                  <Target size={20} />
                </span>
                <div>
                  <h3 className="text-sm font-medium text-primary">
                    Connect YearPlanner to Mastery Data
                  </h3>
                  <p className="text-xs text-muted mt-0.5 leading-relaxed">
                    Automatically computes daily blueprint targets and displays &ldquo;Today&apos;s Set&rdquo; on your YearPlanner calendar.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={adaptiveMasteryPlan.enabled}
                aria-label="Toggle adaptive mastery in YearPlanner"
                onClick={() =>
                  updateAdaptiveMasteryPlan({
                    enabled: !adaptiveMasteryPlan.enabled,
                  })
                }
                className="apple-switch shrink-0"
              >
                <span className="apple-switch-thumb" />
              </button>
            </div>

            {/* Expanded Configuration Controls when Enabled */}
            {adaptiveMasteryPlan.enabled && (
              <div className="pt-5 border-t space-y-6" style={{ borderColor: 'var(--ca-border)' }}>
                {/* Target Milestone / Goal Selection */}
                <div>
                  <label htmlFor="settings-adaptive-goal" className="block text-xs font-medium text-primary mb-2">
                    Target Milestone &amp; Objective
                  </label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {[
                      'Campus Placements in 45 Days',
                      'FAANG Interview in 30 Days',
                      'Summer Internship in 60 Days',
                      'Algorithm Mastery in 90 Days',
                    ].map((preset) => {
                      const isSelected = adaptiveMasteryPlan.targetGoal === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const days = preset.includes('30') ? 30 : preset.includes('45') ? 45 : preset.includes('60') ? 60 : 90;
                            const targetDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                            updateAdaptiveMasteryPlan({
                              targetGoal: preset,
                              targetDays: days,
                              targetDate,
                              dailyPace: Math.max(1, Math.ceil(25 / days)),
                            });
                          }}
                          className={`apple-press px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                            isSelected
                              ? ''
                              : 'text-muted hover:text-primary'
                          }`}
                          style={
                            isSelected
                              ? {
                                  borderColor: 'var(--ca-accent-solid)',
                                  backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                                  color: 'var(--ca-accent-solid)',
                                }
                              : { borderColor: 'var(--ca-border)' }
                          }
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="settings-adaptive-goal"
                    type="text"
                    value={adaptiveMasteryPlan.targetGoal}
                    onChange={(e) => updateAdaptiveMasteryPlan({ targetGoal: e.target.value })}
                    placeholder="e.g. Placements in 45 days, here's today's set"
                    className="form-input text-xs py-2 w-full"
                  />
                </div>

                {/* Days remaining slider */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-primary">Timeline Horizon</span>
                    <span
                      className="text-xs font-mono font-medium px-2 py-0.5 rounded-md tabular-nums"
                      style={{
                        color: 'var(--ca-accent-solid)',
                        backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                      }}
                    >
                      {adaptiveMasteryPlan.targetDays} Days Target
                    </span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={180}
                    step={1}
                    value={adaptiveMasteryPlan.targetDays}
                    onChange={(e) => {
                      const days = Number(e.target.value);
                      const targetDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                      updateAdaptiveMasteryPlan({
                        targetDays: days,
                        targetDate,
                        dailyPace: Math.max(1, Math.ceil(25 / days)),
                      });
                    }}
                    className="w-full accent-[var(--ca-accent-solid)]"
                  />
                </div>

                {/* Dynamic Calculated Pacing Preview Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
                    <p className="text-xs font-medium text-muted">Daily target pace</p>
                    <p className="mt-1 text-base sm:text-lg font-semibold text-primary flex items-center gap-1.5 tabular-nums">
                      <Flame size={16} className="text-orange-500" />
                      <span>{Math.max(1, Math.ceil(25 / adaptiveMasteryPlan.targetDays))} blueprints / day</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">To complete 25 blueprints</p>
                  </div>

                  <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
                    <p className="text-xs font-medium text-muted">Target completion</p>
                    <p className="mt-1 text-base sm:text-lg font-semibold text-primary flex items-center gap-1.5 tabular-nums">
                      <Calendar size={16} style={{ color: 'var(--ca-accent-solid)' }} />
                      <span>{adaptiveMasteryPlan.targetDate}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">{adaptiveMasteryPlan.targetDays} days remaining</p>
                  </div>

                  <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
                    <p className="text-xs font-medium text-muted">Curriculum scope</p>
                    <p className="mt-1 text-base sm:text-lg font-semibold text-emerald-500 flex items-center gap-1.5">
                      <CheckCircle2 size={16} />
                      <span>Curated Blueprints</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">5 Core Algorithmic Patterns</p>
                  </div>
                </div>

                {/* Adaptive Options Toggle */}
                <div className="pt-2">
                  <PrivacyToggle
                    label="Prioritize Unmastered & Harder Patterns First"
                    description="Dynamically pushes patterns with lower completion rates to the front of today's set."
                    checked={adaptiveMasteryPlan.prioritizeWeakPatterns}
                    onChange={(checked) => updateAdaptiveMasteryPlan({ prioritizeWeakPatterns: checked })}
                    icon={Sliders}
                  />
                </div>

                {/* Navigation CTA */}
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-muted">
                    Adaptive plan is active in YearPlanner.
                  </span>
                  <Link
                    to="/year"
                    className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
                    style={{ color: 'var(--ca-accent-solid)' }}
                  >
                    <span>View Today&apos;s Set in YearPlanner</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Topic: Account & Security */}
        <section aria-labelledby="settings-account-title">
          <h2
            id="settings-account-title"
            className="text-xl sm:text-2xl font-semibold text-primary tracking-tight mb-6"
          >
            Account & Authentication
          </h2>

          <div>
            {user ? (
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 p-5 rounded-xl border transition-colors"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-medium text-sm select-none"
                    style={{
                      background: 'color-mix(in srgb, var(--ca-accent-solid) 14%, var(--ca-surface-muted))',
                      color: 'var(--ca-accent-solid)',
                      border: '1px solid color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                    }}
                  >
                    {user?.name ? (
                      user.name
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()
                    ) : (
                      <UserRound size={18} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-medium text-primary truncate">
                        {user.name || 'Developer'}
                      </h3>
                      {user?.role === 'admin' && (
                        <span
                          className="rounded-full border px-2 py-0.5 text-xs font-medium"
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 14%, transparent)',
                            color: 'var(--ca-accent-solid)',
                            borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                          }}
                        >
                          Administrator
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="truncate">{user.email || 'No email connected'}</span>
                      {user?.email && (
                        user.email_verified ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                            <CheckCircle2 size={10} /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                            <Clock size={10} /> Unverified
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-2.5 flex-wrap sm:shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0"
                  style={{ borderColor: 'var(--ca-border)' }}
                >
                  {!user?.email_verified && (
                    <Link
                      to="/verify-email"
                      className="btn-secondary py-2 px-3 text-xs font-medium"
                    >
                      Verify email
                    </Link>
                  )}
                  <Link
                    to="/forgot-password"
                    className="btn-secondary py-2 px-4 text-xs font-medium flex items-center gap-1.5"
                  >
                    <KeyRound size={13} />
                    <span>Reset password</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="btn-secondary py-2 px-4 text-xs font-medium flex items-center gap-1.5 hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                  >
                    <LogOut size={13} />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 p-5 rounded-xl border transition-colors"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-medium text-sm select-none"
                    style={{
                      background: 'color-mix(in srgb, var(--ca-accent-solid) 14%, var(--ca-surface-muted))',
                      color: 'var(--ca-accent-solid)',
                      border: '1px solid color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                    }}
                  >
                    <UserRound size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-primary">Guest Account</h3>
                    <p className="mt-0.5 text-xs text-muted">
                      You are exploring PrismCode as a guest. Sign in to save settings, sync editor preferences, and track progress.
                    </p>
                  </div>
                </div>

                <Link
                  to="/login"
                  state={{ from: { pathname: '/settings' }, backgroundLocation: { pathname: '/settings' } }}
                  className="btn-primary py-2 px-4 text-xs font-semibold shrink-0"
                >
                  Sign in to your account
                </Link>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
