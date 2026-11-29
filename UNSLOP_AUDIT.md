# PrismCode — Unslop UI Audit & Direction

> Audited using **unslop** by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.

## 1. Verdict: How Much to Change

**Heavy slop (full 9-pass unslop recommended on shared chrome, `src/index.css`, and primary landing/dashboard surfaces, then studio polish).**

PrismCode has solid functional structure (theme/palette switcher, Monaco workspace, multi-mode studios, spaced repetition, and proctored lockouts), so **keep all features, routes, and section order**. The visual layer, however, carries widespread AI-template tells: multi-layer radial mesh glows, floating orbs, animated logo pulse, `gradient-text` headlines, 893 arbitrary pixel values (`-[...px]`), 113 uppercase tracked labels, 199 `transition-all` / `hover:scale-*` calls, 37 `animate-pulse` / `animate-bounce` / `brand-mark-pulse` loops, generic rotating hero copy, and fake macOS window chrome.

---

## 2. Audit Findings (by `references/signs.md`)

### Surfaces and Color
- **Multi-radial background color washes & glowing mesh** in `src/index.css` (`--ca-mesh-gradient`, `--ca-bg-glow-1`, `--ca-bg-glow-2` at lines 78–89, 116–128, 155–278) → replace with a single quiet tinted neutral ramp per theme/palette; no radial washes behind content.
- **Gradient hero panel + glow shadow** in `src/index.css` (`.hero-panel` at lines 565, 585, 715–735) → replace with a flat raised surface and a subtle hairline border (`6–10%` primary text opacity).
- **Floating blurred orbs & ambient background blobs** in `src/components/DashboardHero.tsx` (lines 100–101), `src/pages/DailyChallenges.tsx` (line 95), `src/index.css` (`.hero-orb`, `.hero-orb-one`, `.hero-orb-two` at lines 566–568, 722–723, 1050–1051), and `src/pages/Dashboard.tsx` (ambient amber radial blur at lines 54–60 + decorative `HexagonCluster` at lines 62–68) → remove all decorative blobs, orbs, and hexagons.
- **Gradient text on headings (4 occurrences)** in `src/pages/Dashboard.tsx` (line 74), `src/pages/Contests.tsx` (lines 951, 1043), and `src/pages/Projects.tsx` (line 36) (`text-transparent bg-clip-text bg-linear-to-r ...`) → solid primary text color.
- **Colored glow shadows on certificates & brand mark** in `src/lib/certificates.ts` (lines 87, 95, 103, 111, 120: `shadow-[0_0_20px_rgba(...)]`), `src/components/PrismLogo.tsx` (line 23: `drop-shadow-xs`), and `src/index.css` (lines 34–35, 924–925: `--shadow-glow`, `drop-shadow(...)`, and `.btn-primary` colored shadow at line 637) → remove glows; use surface steps + hairlines on dark, soft neutral shadows on light.

### Type
- **Heavy heading/label weights (`700–900`)** across `src/components/PrismLogo.tsx` (lines 61, 79: `font-bold`), `src/components/DashboardHero.tsx` (line 114: `font-bold`), `src/pages/Dashboard.tsx` (lines 72, 160: `font-extrabold`, `font-bold`), `src/components/TopNavbar.tsx` (line 154: `font-bold`), `src/components/Layout.tsx` (line 143: `font-bold`), and `src/index.css` (`.nav-link-active`, `.btn-primary`, `.btn-ghost` at lines 534, 543, 545) → limit interface and heading weights to `400` and `500` (rare `600`); drive hierarchy with size and text color role.
- **Uppercase tracked labels (113 matches)** in `src/components/PrismLogo.tsx` (lines 65, 83: `uppercase tracking-[0.2em]`), `src/components/interview/InterviewHUD.tsx` (line 130), `src/components/interview/InterviewScorecardView.tsx` (lines 134, 175, 266, 346–401), `src/components/interview/ProblemBrief.tsx` (lines 54, 93), `src/components/interview/InterviewHistoryModal.tsx` (line 134), and `src/components/mastery/BruteForceCompare.tsx` (line 73) → switch to sentence case with normal (`0`) or `+0.01em` tracking.
- **Too many font families loaded** in `index.html` (lines 48–49 loading `Geist Mono`, `Instrument Serif`, `Inter`, `JetBrains Mono`, `Manrope`, `Montserrat`, `Roboto`, plus Fontshare `Supreme`) → narrow to 1 interface family + 1 mono partner.
- **Sub-11px tiny text** in `src/components/DashboardHero.tsx` (lines 144, 147: `text-[10px]`), `src/components/PrismLogo.tsx` (line 83: `text-[10px]`), `src/components/interview/InterviewCodeRunner.tsx` (lines 463–513: `text-[10px]`), `src/components/interview/InterviewHistoryModal.tsx` (lines 100, 110: `text-[10px]`), `src/components/spacedRepetition/SpacedRepetitionWidget.tsx` (line 87: `text-[10px]`), `src/pages/ContestArena.tsx` (line 391: `text-[10px]`), and `src/components/profile/ClaimCertificateModal.tsx` (line 115: `text-[10px]`) → minimum `12px` (`text-xs`) for meta/labels.

### Icons & Emojis
- **Literal emojis in UI/copy (4 matches)** in `src/pages/ForgotPassword.tsx` (line 90: `💡`), `src/lib/certificates.ts` (lines 48, 65: `🎓`, `🏆`), and `src/pages/YearPlanner.tsx` (line 572 comment) → replace UI emoji (`💡`) with a Lucide icon (`16px`, `1.5` stroke) or plain label.
- **`Sparkles` used as default AI / promotional trope (111 `Sparkles` / icon-trope matches)** in `src/components/ai/AiCoachPanel.tsx` (line 240), `src/components/ai/FocusedAiCoach.tsx` (line 90), `src/components/ai/GlobalAiDrawer.tsx` (line 99), `src/components/ai/StudyCoachButton.tsx` (line 9), `src/pages/Contests.tsx` (line 946), and `src/components/interview/InterviewHUD.tsx` (line 175) → replace `Sparkles` with purpose-specific Lucide icons (e.g., `Terminal`, `MessageSquare`, `Code2`, `Compass`) or plain text labels at unified `16px` / `strokeWidth={1.5}` in secondary/muted text color.

### Spacing & Radius
- **893 arbitrary pixel classes (`-[...px]`)** across `src/` including `src/components/DashboardHero.tsx` (line 91: `rounded-[28px]`, line 114: `sm:text-[38px]`), `src/components/TopNavbar.tsx` (line 140: `h-[52px]`, line 141: `max-w-[1560px]`, line 154: `sm:text-[15px]`), `src/components/Layout.tsx` (line 133: `w-[290px]`), and `text-[10px]` / `text-[11px]` across studio components → normalize spacing, heights, and radii onto the 4px grid (`h-14` / `56px` navbar, `rounded-2xl` / `16px` panels, `rounded-xl` / `12px` cards, `rounded-lg` / `8px` controls).
- **Oversized / nested radius mismatch** in `src/components/DashboardHero.tsx` (`rounded-[28px]` outer vs `rounded-lg` inner badge) and `src/pages/Dashboard.tsx` (`rounded-2xl sm:rounded-3xl` cards) → apply nested radius math (`inner = outer - padding`, controls `8–10px`, cards `12–16px`, panels `14–20px`).

### Copy
- **Generic rotating template headlines & hype phrasing** in `src/components/DashboardHero.tsx` (lines 14–40: `"Ready to sharpen your problem-solving edge?"`, `"Every problem is a new opportunity to think deeper, write cleaner code, and become a better engineer."`), `src/components/PrismLogo.tsx` (lines 66, 84: `"Level up your logic"`), and `src/pages/Dashboard.tsx` (lines 72–83: `"What you'll Master on PrismCode — A Structured, hands-on ecosystem engineered to take you from Foundational Mechanics..."`) → rewrite in plain, specific words about PrismCode's actual practice workspace, pattern drills, and mock interviews.
- **Fake status badge & exclamation marks** in `src/components/DashboardHero.tsx` (line 148: `"✓ Small steps add up · Keep going!"`), `src/components/auth/ClerkSetupScreen.tsx` (line 99: `"Key saved! Reloading application…"`), `src/components/interview/FocusGuardBanner.tsx` (line 28: `"automatically submit your interview!"`), and `src/components/Layout.tsx` (line 32: `"Projects (Soon)"`) → remove exclamation marks and filler encouragement copy.

### Components & Landing Hero
- **Pulsing brand logo mark** in `src/components/PrismLogo.tsx` (lines 59, 77: `brand-mark-pulse`), `src/pages/Auth.tsx` (line 327), `src/components/auth/AuthStatusScreen.tsx` (line 25), and `src/components/auth/ClerkSetupScreen.tsx` (line 47) → render static flat mark.
- **Decorative fake macOS editor card with typing loop** in `src/components/DashboardHero.tsx` (lines 139–150: traffic-light dots + typing `function levelUp()`) → replace with a calm, real PrismCode product preview showing an actual problem statement/test result or keep the hero asymmetric with a real workspace snapshot.
- **Pulsing status pills** in `src/components/spacedRepetition/SpacedRepetitionWidget.tsx` (line 87), `src/components/profile/ClaimCertificateModal.tsx` (line 115), `src/pages/ContestArena.tsx` (line 391), and `src/pages/Contests.tsx` (lines 324, 468) → make status badges static; only genuinely live server/timer indicators keep a minimal dot.

### Motion
- **37 looping `animate-pulse` / `animate-ping` / `animate-bounce` / `brand-mark-pulse` uses** across `src/` (including `OverviewSections.tsx` line 262 `Flame`, `ActiveFillInDrill.tsx` line 260 `animate-bounce`, `MistakeNoteBox.tsx` line 63, `CompanyCard.tsx` line 106, `CallStackInspector.tsx` line 48) → remove all non-live pulsing/bouncing loops.
- **199 `transition-all` / `hover:scale-*` uses** across `src/` (e.g., `InterviewCodeRunner.tsx`, `InterviewHUD.tsx`, `InterviewScorecardView.tsx`, `Dashboard.tsx` line 152, `PrismLogo.tsx` line 23) + `hover:-translate-y-0.5` on `.btn-primary` (`src/index.css` line 543) → replace with explicit `transition-colors` or `transition-[transform,opacity]` and subtle surface steps (no card scale or lift jumps).
- **Infinite background drift & scroll-reveal scaling** in `src/index.css` (`ca-orb-drift-one/two` lines 1050–1051) and `src/pages/Dashboard.tsx` (`AnimatedRoadmapCard` `scale-[0.95]` → `scale-100` at lines 143–149) + route-level `gsap.fromTo('.page-enter', ...)` in `src/components/Layout.tsx` (lines 81–89) → simplify to one subtle fade/rise entrance on initial content only, or keep workspace views instant.

---

## 3. Proposed Direction (Confirmation Required Before Editing)

- **Product.** PrismCode is an algorithm practice, pattern-mastery, code-review, and timed interview preparation workspace for software engineers.
- **Character.** Exact, focused, unhurried.
- **World.** A calibrated engineering bench: dark graphite/ink instruments, crisp monospace readouts, and restrained syntax color reserved strictly for code, diffs, and test verdicts.
- **Moments.** (1) The live code workspace / problem preview with real test-case pass/fail output and execution trace; (2) the progress/activity & mastery charts on the overview and progress views.
- **Signature.** Hairline rule borders with tabular monospace metadata tags (problem ID, complexity, language, verdict) aligned on a tight 4px baseline.

---

## 4. Planned 9 Passes (Pending Your Go-Ahead)

1. **Spacing:** Enforce 4px scale across `TopNavbar` (`56px` height), `Layout`, `Dashboard`, and studio cards; replace arbitrary `-[...px]` values and align icon/label columns.
2. **Color:** Strip `--ca-mesh-gradient` color washes, `.hero-orb` glows, gradient text, and colored button/certificate shadows; standardize on neutral graphite/ink surface steps + 6–10% hairlines + 1 clean accent per palette.
3. **Icons:** Remove all UI emojis and decorative `Sparkles`; standardize Lucide icons to `16px`, `strokeWidth={1.5}`, and secondary/muted text colors.
4. **Copy:** Replace rotating hype hero lines, `"Level up your logic"`, exclamation marks, and `"✓ Small steps add up · Keep going!"` with concrete PrismCode copy.
5. **Type:** Consolidate Google Fonts in `index.html` (e.g., `Inter` or `Geist` + `JetBrains Mono` / `Geist Mono`), drop `700–900` weights to `400–500` (`600` rare), convert 113 uppercase tracked labels to sentence case, and enforce `tabular-nums` + `>= 12px` meta text.
6. **Layout:** Refine `DashboardHero` composition (remove fake macOS dots/orbs, pair concrete copy with a real problem/verdict preview), keep section order intact, and balance card grid proportions.
7. **Details:** Fix nested radii (`8px` controls, `12–16px` cards), convert glowing pills to quiet mono/hairline badges, and enforce visible keyboard focus rings.
8. **Visuals:** Remove `HexagonCluster` and radial blurs on `Dashboard.tsx` and `DailyChallenges.tsx`; keep richness inside the code preview and progress/chart moments.
9. **Motion:** Remove `brand-mark-pulse`, orb drift, `animate-bounce`, non-live `animate-pulse`, `transition-all`, and `hover:scale-*`; use explicit `transition-colors` / `transition-[transform,opacity]` with one ease-out curve.

---

## 5. Next Step

No source files were modified. Reply to confirm:
1. Whether you approve the **Proposed Direction** above (or want a different tint/typeface/accent), and
2. Whether you want me to apply the 9 passes across **the shared chrome + `Dashboard` / `src/index.css` first** or **the entire frontend**.
