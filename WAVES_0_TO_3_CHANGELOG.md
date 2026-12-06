# PrismCode Waves 0–3: Changes and Website Guide

**Updated:** 6 December 2026

> **Scope note:** This guide summarizes features visible in the repository, its commit history, and the existing project docs. The referenced `live_ai_editor_agent_plan.md` was not available in the workspace, so the wave headings below are descriptive groupings rather than copied component names from that plan.

## Quick start

When PrismCode is running locally, open `http://localhost:5173`. Start the API in another terminal if a feature needs backend execution or AI services:

```powershell
npm --prefix backend run dev
npm run dev
```

Some pages and saved progress require sign-in. AI availability depends on the backend and provider configuration.

## Wave 0 — Platform and safety foundations

- Added persistence foundations for adaptive skill progress, project milestones, and interactive interview sessions.
- Added server-side AI access and proctoring checks. Contest, interview, and placement sessions determine when coaching is locked, rather than trusting settings sent by the browser.
- Added the AI service foundation: account credits, request checks, provider routing, and safe rendering of AI responses.

Most of this wave works behind the scenes. Learners see its effects in saved progress and in AI controls becoming unavailable during protected rounds.

**Where to see it:** `/progress` for practice progress; `/contests`, `/interview`, and `/placement` for the protected practice areas. Progress and some preparation pages require sign-in.

## Wave 1 — PrismCode AI and editor assistance

- Added the shared AI drawer with **Ask**, **Guide**, and **Live Coach** modes.
- Added inline AI autocomplete and its availability status in the standalone editor. Local completions and snippets remain available when AI autocomplete is unavailable.
- Added voice input and editor shortcuts for opening AI, opening Live Coach, and controlling autocomplete.

**Where to see it:** Open the AI control in the top navigation on a page, or press **Ctrl+Shift+A**. Open **Learn → Code Editor** (`/editor`) to see autocomplete; **Tab** accepts a suggestion, **Alt+Backslash** requests a longer suggestion, and **Alt+Shift+I** toggles autocomplete. **Alt+Shift+L** opens Live Coach when available.

## Wave 2 — Live editor agent and guided workspaces

- Added an editor agent that can discuss the current code, make editor changes, stop an in-progress action, and offer a **Run to verify** action when a proposed change can be checked.
- Added live editor effects that let the agent make and undo tracked edits in the editor.
- Added interactive coding interviews and a System Design Studio launch flow.
- Added guided multi-file project workspaces with milestones and saved progress.
- Expanded coding tools with JavaScript tracing and SQL practice/execution support.

**Where to see it:**

- **Code Editor** (`/editor`): select the **AI Assistant** button in the editor toolbar to open the editor agent. Use the language selector and console to run code.
- **Mock Interview** (`/interview`): select **Interactive AI Coding Interview** or **System Design Studio** and start a session. The session workspace requires sign-in.
- **Projects** (`/projects`): choose a project to open its milestone-based workspace.
- **Coding Workspace** (`/workspace/{problem-id}`): open a problem from `/problems`; use **Visual trace** for supported Python problems. SQL practice is available from the Placement area when that practice tab is present.

## Wave 3 — Verified problem content and intuition walkthroughs

- Expanded the problem catalog with curated arrays/matrices, hashing, and string questions. The importer validates question data, creates starter templates for JavaScript, TypeScript, Python, Java, C++, C, Go, and Rust, and runs executable reference solutions against sample and hidden cases before publishing.
- Added the interactive **Intuition Walkthrough** to the solutions panel. It lets learners step through brute-force and optimal approaches, including explanatory snapshots.
- Audited the source-backed catalog against its references and corrected several mismatched expected results and reference solutions.

The practice pool contains **333 questions**. **261** questions are backed by the three 100-question source banks and were checked against their executable references. Other source items remain out of the catalog when they duplicate an existing entry or do not have a clear executable contract.

**Where to see it:** Open `/problems`, search or filter for an arrays/matrices, hashing, or strings problem, then open its Coding Workspace. Open the **Solutions** or editorial area to see an Intuition Walkthrough when that problem has walkthrough data. Three problems currently have authored walkthroughs: **Move Zeroes**, **4Sum**, and **Find All Anagrams**.

## Website map

| Feature | Website location | What to open |
| --- | --- | --- |
| Overview and global AI | `/dashboard` or any page | Use the top navigation AI control; **Ctrl+Shift+A** opens the AI drawer. |
| Inline autocomplete and editor agent | `/editor` | **Learn → Code Editor**; use the sparkle/completion indicator and **AI Assistant** button. |
| Problem bank and new catalog questions | `/problems` | Search by topic or title, then open a problem. |
| Run, submit, visual trace, and editorial | `/workspace/{problem-id}` | Open a problem from the bank; use the editor, **Visual trace**, and **Solutions** area. |
| Pattern Mastery | `/mastery` | Choose a pattern blueprint and open its guided studio. |
| Debugging Arena | `/review` | Choose a scenario and open its review workspace. |
| Role-specific practice | `/role-specific` | Choose a Frontend UI, Backend API, or SQL challenge. |
| Interactive interviews | `/interview` | Choose an interactive coding or system design mode. |
| Guided projects | `/projects` | Open a project and continue through its milestones. |
| Progress and planning | `/progress`, `/year` | Review tracked activity and plan practice. |

Use the **Learn**, **Practice**, **Prep**, and **Compete** navigation menus to move between these sections. Press **Ctrl+K** to search navigation and quick actions.

## Source pointers

- Routes and access rules: `src/App.tsx`
- Navigation and global AI controls: `src/components/TopNavbar.tsx`
- Standalone editor and editor agent: `src/pages/StandaloneEditor.tsx`, `src/hooks/useEditorAgent.ts`, `src/components/ai/EditorAgentChat.tsx`
- Problem walkthrough UI: `src/components/IntuitionWalkthrough.tsx`, `src/components/SolutionsPanel.tsx`
- Catalog references and importer: `backend/src/data/rawCatalogReferences.ts`, `backend/scripts/verifyAndImportCatalog.ts`, `backend/src/data/questionCatalog.json`
- Wave 0 persistence migration: `backend/prisma/migrations/20261206000000_platform_upgrade_wave0/migration.sql`

## Verification notes

- Wave 3 added 20 verified questions to the practice catalog, bringing it from 313 to 333.
- All 261 published source-backed questions passed their sample and hidden reference checks, and their stored catalog cases matched the verified source cases.
