# PrismCode — Frontend Unslop Audit & Suggested Changes

> Audited using **unslop** by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.

## 1. Verdict

**Light slop (Polish mode across the frontend).**

The core design system (`index.html`, `src/index.css`, `TopNavbar`, `DashboardHero`) is already clean — zero `transition-all`, zero `hover:scale-*`, no rainbow mesh gradients, no floating orbs, and only `Inter` + `JetBrains Mono` loaded in `index.html`. What remains is a set of specific craft issues concentrated in `Progress.tsx`, `Admin.tsx`, `ShareSolutionModal.tsx`, `Dashboard.tsx`, legal pages, and AI components:

| Sign (`references/signs.md`) | Current Count (`src/`) | Primary Hotspots |
| --- | --- | --- |
| Off-4px spacing (`*-3.5` / `14px`) | 169 | `Admin.tsx`, `Auth.tsx`, `Dashboard.tsx`, `AiCoachPanel.tsx`, `GlobalAiDrawer.tsx` |
| Sub-12px text (`text-[10px]`, `text-[11px]`) | 95 | `Progress.tsx` (36), `Admin.tsx` (11), `AiCoachPanel.tsx` (7), `ShareSolutionModal.tsx` (6) |
| Heavy weights (`font-bold` / `700+`) | 84 | `Progress.tsx` (18), `PrivacyPolicy.tsx` (14), `TermsOfService.tsx` (14), `ShareSolutionModal.tsx` (10), `Workspace.tsx` (7) |
| `Sparkles` AI icon trope | 9 | `TopNavbar.tsx`, `AiCoachPanel.tsx`, `FocusedAiCoach.tsx`, `GlobalAiDrawer.tsx`, `StudyCoachButton.tsx` |
| Uppercase tracked labels (`uppercase tracking-*`) | 7 | `Dashboard.tsx` (3), `AiCoachPanel.tsx` (1), `FocusedAiCoach.tsx` (1), `TermsOfService.tsx` (1) |
| Looping `animate-pulse` | 6 | `AiUiPrimitives.tsx` (4), `LiveCoachFloatingBar.tsx` (1), `LiveCoachPanel.tsx` (1) |
| Wordy `...` placeholders | 15+ | `Problems.tsx`, `Contests.tsx`, `Admin.tsx`, `ReviewHub.tsx`, `RoleSpecificHub.tsx`, `PlacementHub.tsx` |

---

## 2. Direction

- **Product:** PrismCode is an algorithm practice, pattern-mastery, code-review, and timed interview workspace for software engineers.
- **Character:** `quiet, technical, deliberate`
- **World:** An engineer's workbench — graphite surfaces, monospace telemetry, and restrained syntax color reserved for code, diffs, and test verdicts.
- **Moments:** The live TypeScript `two-sum.ts` execution preview on the dashboard hero and the progress/activity heatmaps and charts.
- **Signature:** Tabular monospace metadata (`14 ms · 12.4 MB`, `01` / `02` / `03`, keycaps) paired with 6–10% hairline borders.

---

## 3. Suggested Changes by Pass (with File & Line Targets)

### Pass 1 — Spacing (4px Grid)
- **Normalize `*-3.5` (`14px`) to `*-3` (`12px`) or `*-4` (`16px`)** across 169 occurrences:
  - `src/pages/Dashboard.tsx` (line 160: `mt-3.5` → `mt-3`)
  - `src/pages/Admin.tsx`, `src/pages/Auth.tsx` (line 348), `src/pages/ContestArena.tsx` (line 458)
  - `src/components/ai/GlobalAiDrawer.tsx`, `src/components/ai/LiveCoachPanel.tsx`, `src/components/ai/AiCoachPanel.tsx` (`p-3.5`, `px-3.5`, `py-3.5` → `p-4`, `px-3` or `px-4`)
- **Remove isolated single-button row** in `src/pages/Dashboard.tsx` (lines 31–37): fold `StudyCoachButton` into the hero or section header instead of a standalone `flex justify-end` strip.

### Pass 2 — Color & Chrome Restraint
- **Keep `Explore practice` chrome quiet** in `src/pages/Dashboard.tsx` (lines 93–129): instead of giving each stage card its own hue (`sky`, `teal`, `amber`) across icons, dots, and links, keep stage icons and supporting row icons in `text-muted` / `text-secondary` and reserve color for a single active/featured indicator.
- **Tinted glass vs flat raised surface:** `src/index.css` (`.apple-glass-sheet`, `.apple-glass-popover`) uses `inset 0 1px 0` specular highlights; if strict `unslop` surface restraint is desired on non-overlay panels, keep docked/inline surfaces flat (`var(--ca-surface)` + hairline `var(--ca-border)`).

### Pass 3 — Icons
- **Replace `Sparkles` AI trope** (9 occurrences) with purpose-specific Lucide icons (`MessageSquare`, `Terminal`, `Code2`) at `16px`, `strokeWidth={1.5}`:
  - `src/components/TopNavbar.tsx` (lines 20, 510)
  - `src/components/ai/AiCoachPanel.tsx` (lines 2, 249)
  - `src/components/ai/FocusedAiCoach.tsx` (lines 2, 127, 130)
  - `src/components/ai/GlobalAiDrawer.tsx` (lines 3, 160)
  - `src/components/ai/StudyCoachButton.tsx`
- **Unify icon sizing and stroke** in `src/pages/Dashboard.tsx`: standardize `StageIcon` (`20px`/`1.7`), `ArrowRight` (`16px`/`14px`, `1.8`/`1.75`), and `getCardIcon` (`16px`/`1.5`) to `16px`, `strokeWidth={1.5}`, `text-muted` / `text-secondary`.

### Pass 4 — Copy
- **Remove trailing periods on single-sentence subheads and card summaries:**
  - `src/pages/Dashboard.tsx` (lines 55, 70–78, 97, 109, 121)
- **Trim wordy `...` placeholders** to concise nouns:
  - `src/pages/Problems.tsx` (lines 324, 483), `src/pages/Contests.tsx` (lines 990, 1082), `src/pages/ReviewHub.tsx` (line 171), `src/pages/RoleSpecificHub.tsx` (line 309), `src/pages/PlacementHub.tsx` (line 477), `src/pages/Admin.tsx` (lines 573, 633, 824), `src/pages/StandaloneEditor.tsx` (line 1059) — e.g. `"Search problems..."` → `"Search problems"`, `"Enter standard input..."` → `"Standard input (stdin)"`.

### Pass 5 — Typography
- **Convert uppercase tracked labels to sentence case** (6 TSX occurrences):
  - `src/pages/Dashboard.tsx`: line 48 (`Your next steps`), line 168 (`Featured`), line 191 (`Also in this stage`) — remove `uppercase` and `tracking-[0.12em]` / `tracking-[0.16em]`.
  - `src/components/ai/AiCoachPanel.tsx`: `Hint ladder` (`uppercase tracking-wider` → sentence case, `text-xs font-medium`).
  - `src/components/ai/FocusedAiCoach.tsx`: `Quick actions` (`uppercase tracking-wider` → sentence case, `text-xs font-medium`).
  - `src/pages/TermsOfService.tsx`: line 390.
- **Step `font-bold` (700) down to `font-medium` (500) or `font-semibold` (600):**
  - Priority files: `src/pages/Progress.tsx` (18), `src/pages/PrivacyPolicy.tsx` (14), `src/pages/TermsOfService.tsx` (14), `src/components/ShareSolutionModal.tsx` (10), `src/pages/Workspace.tsx` (7), `src/pages/Admin.tsx` (5).
- **Lift sub-12px text (`text-[10px]` / `text-[11px]`) to `text-xs` (`12px`):**
  - Priority files: `src/pages/Progress.tsx` (36), `src/pages/Admin.tsx` (11), `src/components/ai/AiCoachPanel.tsx` (7), `src/components/ShareSolutionModal.tsx` (6), `src/components/TopNavbar.tsx` (4), `src/components/ai/LiveCoachPanel.tsx` (4), `src/pages/Workspace.tsx` (4).

### Pass 6–8 — Layout, Details & Visuals
- `src/pages/Progress.tsx`: ensure one primary chart leads visually, secondary breakdown panels use compact rows/bars, and all stat figures use `tabular-nums`.
- `src/pages/Dashboard.tsx`: keep the 3 stage cards aligned (`Featured` block + `Also in this stage` list) with quiet hairline dividers and consistent `rounded-xl` / `rounded-2xl` nested radii.

### Pass 9 — Motion
- **Keep live-only pulse indicators:** `LiveCoachFloatingBar.tsx` (line 17) and `LiveCoachPanel.tsx` (line 103) represent active live audio sessions and can stay; in `src/components/ai/AiUiPrimitives.tsx` (lines 99–101, 110), replace the 3 `animate-pulse` dots with a single calm `LoaderCircle` spinner (`animate-spin`) to reduce visual noise.
- Continue avoiding `transition-all` and `hover:scale-*` (currently `0` occurrences across `src/`).

---

## 4. Recommended Implementation Order

1. **Quick global polish:** `Dashboard.tsx`, `TopNavbar.tsx`, and `src/components/ai/*` (uppercase labels, `Sparkles` → `MessageSquare`/`Terminal`, `*-3.5` → 4px scale, `text-[11px]` → `text-xs`, trailing periods).
2. **Analytics & workspace density pass:** `Progress.tsx` (36 sub-12px labels, 18 `font-bold` uses) and `Workspace.tsx` / `ShareSolutionModal.tsx`.
3. **Admin & Hub copy/weight cleanup:** `Admin.tsx`, `Problems.tsx`, `Contests.tsx`, `PrivacyPolicy.tsx`, `TermsOfService.tsx`.
