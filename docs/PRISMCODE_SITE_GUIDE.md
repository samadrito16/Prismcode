# PrismCode Website Guide

This is the user-facing help reference for PrismCode. Each section is written so it can be read on its own by a learner or used as a retrieval chunk by the PrismCode AI Guide. Routes are relative to the PrismCode website. Features and access rules can change; when the site UI differs from this guide, follow the current UI and update this file.

## PrismCode at a glance

**Route:** `/dashboard`
**Search phrases:** what is PrismCode | what can I do here | platform overview | coding practice site | where should I start

PrismCode is a coding practice and interview preparation platform. It combines algorithm problems, guided learning, timed preparation, code review exercises, browser-based coding workspaces, and progress tools. Start at Overview (`/dashboard`) to see the main practice areas. Use Learn for Pattern Mastery, Learning Paths, and the standalone Code Editor; Practice for Problems, Daily Challenges, Debugging Arena, and role-specific tasks; Prep for mock interviews and placement assessments; and Compete for contests and the leaderboard. Year Planner and Settings are also available from the main navigation. Some learning and tracking pages require an account. If you are sent to sign in, return to the page after signing in.

## Find a page and move around

**Route:** `/dashboard`
**Search phrases:** where is a feature | navigation menu | how do I find | open a page | site menu | command palette

On a computer, use the top navigation menus: Learn, Practice, Prep, and Compete. On a narrow screen, open the navigation menu to see the page list. Overview returns to the dashboard. The main areas are: Learn — `/mastery`, `/learning-paths`, `/editor`; Practice — `/problems`, `/daily-challenges`, `/review`, `/role-specific`, `/projects`; Prep — `/interview`, `/placement`; Compete — `/contests`, `/leaderboard`; tracking — `/year`, `/progress`, `/profile`; preferences — `/settings`. Press Ctrl+K (or Cmd+K on Mac) to open the command palette and search navigation, problems, learning paths, and quick actions. Use the AI Guide if you are unsure which page matches your goal.

## Accounts, sign-in, and email

**Route:** `/login`
**Search phrases:** sign in | log in | create an account | register | sign up | forgot password | verify email

Create an account or sign in from the account menu. Email and password sign-in are supported. Google or GitHub sign-in appears when the site’s authentication provider is configured. Registration asks for a display name, email, password, and password confirmation; passwords must be at least eight characters. Use Forgot Password from the sign-in form to request a reset link. Verification links are handled on the Verify Email page; if one expires, request another from that page. Email delivery depends on the site configuration, so a request message does not guarantee that an email was delivered. Never share your password or verification/reset link in chat. Protected pages may redirect you to sign in and then return you to the page you requested.

## PrismCode AI: Ask, Guide, and Live Coach

**Route:** `/dashboard`
**Search phrases:** how does PrismCode AI work | AI Guide | site help | ask AI | AI credits | live coach | voice coach | open AI drawer

Open PrismCode AI from the navigation bar or a page’s AI control. Ctrl+Shift+A (or Cmd+Shift+A on Mac) opens the AI drawer when it is available. Ask answers programming and computer-science questions and may use account credits; the drawer shows the available balance. Guide is the documentation-based site helper and is free, including for guests. Ask Guide where a feature is, how a tool works, or what a status means. It searches this guide and returns the matching help topic with a page source. Live opens the voice coach when the feature is available; Alt+Shift+L is its shortcut. You can also use the AI Coach in supported coding and learning workspaces for problem-specific hints. AI help is unavailable during protected proctored activity and becomes available again for eligible post-round review. Guide only answers questions covered by PrismCode documentation; try the feature name or page name if a broad question is not recognized.

## Browse and choose coding problems

**Route:** `/problems`
**Search phrases:** find a coding problem | search questions | filter by topic | difficulty filter | bookmark a problem | add a note | review due

Open Problems to browse the problem library. Search by title and use the available topic, difficulty, and review-due filters to narrow the list. A problem card can be opened in its workspace; available quick preview, bookmark, and private-note controls let you inspect or save a problem without starting it. Use the due-for-review filter when you want to revisit material scheduled by spaced repetition. Clear filters if no results appear. Solving and submission details are shown in the problem workspace. A sign-in may be required to save progress or use protected practice pages.

## Solve a problem in the Coding Workspace

**Route:** `/workspace/two-sum`
**Search phrases:** coding workspace | open a problem editor | run test cases | custom input | problem notes | solutions | visual scrubber | compiler error

Open a problem to enter its Coding Workspace. Read the statement and examples, choose a supported language, edit the starter code, and run it against the provided tests. Use the test-case controls to add or adjust visible inputs when available; compare actual output with expected output before submitting. The workspace also includes problem notes and community-solution or editorial areas when available. The AI Coach can give staged hints for the current problem. The Visual Scrubber can step through supported Python execution traces and inspect call-stack or memory changes; it is a learning aid, not a replacement for running tests. Read compiler or runtime messages in the result panel and fix the earliest error first.

## Use the standalone Code Editor

**Route:** `/editor`
**Search phrases:** code editor | scratchpad | run custom code | supported languages | C language | C compiler | standard input | stdin | editor shortcuts | AI autocomplete

The standalone editor is a scratch workspace for custom code. It supports Python 3, JavaScript, TypeScript, C, C++, Java, Rust, and Go. JavaScript and TypeScript run in browser workers, Python runs with Pyodide in WebAssembly, and compiled languages use the backend’s isolated execution service when configured. Enter program input in Output. Browser runtimes can ask for a line beside the program output. When the editor detects that a compiled program or a program that reads all of stdin needs input, it opens and focuses the entry field in Output. Submit the full input to run the program. On wider screens, Output opens beside the editor. Drag the divider to resize it or use the layout button to move Output below the editor. The editor keeps a local draft and remembers the selected language in this browser. Local completion and snippets remain available while AI completion is loading or unavailable. Inline AI completion accepts with Tab; use Alt+Backslash to request a longer completion. The status beside autocomplete explains whether AI suggestions are ready, loading, or unavailable. The editor shortcut reference lists: Ctrl/Cmd+Enter to run, Ctrl/Cmd+S to save the draft locally, Alt+J to toggle the console, Alt+Shift+L to open Live Coach, Ctrl/Cmd+Shift+A to open PrismCode AI, Ctrl/Cmd+Right Arrow to accept the next suggestion word, Esc to dismiss a suggestion, and ? to open the shortcut reference. Alt+Shift+I toggles AI autocomplete. Execution availability and daily limits depend on the language and account plan.

## Follow Guided Learning Paths

**Route:** `/learning-paths`
**Search phrases:** learning paths | guided DSA track | step by step curriculum | path progress | next module | locked module

Learning Paths organize problems into a structured sequence from fundamentals toward interview-level data structures and algorithms. Browse the available tracks, open one that matches your current level, and follow its modules in order. Each path shows its problems and completion progress. When guided sequencing is enabled, later modules may remain locked until prerequisites are complete; use the path’s progress and prerequisite labels to understand what to do next. A learning path is a suggested route through practice, not a timed test. The Patterns and Problem Library areas are available if you prefer to choose exercises yourself.

## Learn with Pattern Mastery

**Route:** `/mastery`
**Search phrases:** Pattern Mastery | algorithm pattern drills | blueprints | subgoal practice | clue quiz | fill in the blank | brute force vs optimal

Pattern Mastery teaches reusable problem-solving patterns through guided blueprints and active drills. The catalog includes Two Pointers, Sliding Window, Hash Maps, Dynamic Programming, and Breadth-First Search, with multiple problems per pattern. A studio may include a problem statement, clue-diagnosis quiz, progressive hints, subgoal or fill-in drills, complexity comparisons, and a code runner. Work through the prompt before opening hints so the diagnosis exercises remain useful. Some hints or review actions unlock in stages. Return to the hub to choose another blueprint or see your mastery progress. Pattern Mastery requires sign-in.

## Practice with Daily Challenges

**Route:** `/daily-challenges`
**Search phrases:** daily challenge | problem of the day | today’s coding problem | daily streak | past daily problems | challenge history

Daily Challenges highlights the current scheduled problem and recent daily picks. Open the challenge workspace to solve it, use the link to a related learning path when shown, and review past challenges from the history list. The page may show a pacing timer and streak indicators. A streak reflects recorded completion activity; it is not a guarantee of a reward or outcome. If today’s challenge is unavailable, open Problems to continue practicing. Daily Challenge history and tracked progress are account features.

## Review code in the Debugging Arena

**Route:** `/review`
**Search phrases:** Debugging Arena | code review practice | find a bug exercise | multi file bug | review scenario | scenario tests | code diff

The Debugging Arena contains multi-file code scenarios with planted defects. Browse or search scenarios, open one, inspect the files and diffs, and use the scenario’s test runner to reproduce incorrect behavior. Add review annotations where supported, classify the issue, and use progressive hints if you need direction. The reference review and score feedback help compare your findings with the scenario rubric. Reset returns files to the starter state. This is a practice environment; do not treat a scenario’s example data as production code or as a real security report. Individual studios require sign-in.

## Complete role-specific engineering tasks

**Route:** `/role-specific`
**Search phrases:** role-specific workspace | frontend task | backend task | SQL pipeline | practical coding challenge | project workspace

Role-Specific Workspaces provide practical tasks for frontend UI work, backend APIs, and SQL pipelines. Select a challenge from the hub to open its multi-file workspace, read the functional requirements, inspect the starter files, implement the task, and run the available automated checks. Use the failing assertions to find which requirement is still unmet. The workspace is designed for focused practice and may not include a full production deployment environment. If you want open-ended custom coding rather than a task, use the standalone Code Editor.

## Prepare with Mock Interviews

**Route:** `/interview`
**Search phrases:** mock interview | start an interview | interview formats | timed coding round | interview history | interview scorecard | focus guard

Choose an interview format from the Interview hub and start a round when you are ready to focus. A live round is timed and uses proctoring safeguards such as focus monitoring. AI coaching is locked during the active round; leaving the interview can trigger auto-submission. After the round ends, open the scorecard or debrief to review performance, missed cases, pacing, and complexity improvements. Use the hub’s history control to review prior attempts. Treat a mock score as practice feedback rather than a hiring result. Interview studios require sign-in.

## Prepare for placement assessments

**Route:** `/placement`
**Search phrases:** placement mock | company assessment | aptitude practice | CS fundamentals | SQL placement | company OA | assessment timer | placement scorecard

Placement Mocks offer company-style preparation across aptitude, computer-science fundamentals, SQL, résumé preparation, and timed assessments. Browse the hub, choose an assessment or preparation track, and read its instructions before starting. Timed assessments may include section timers, a virtual calculator, and a post-submission scorecard. You can switch assessments from the hub; unsaved progress may need to be confirmed. Practice material and score estimates are preparation aids and do not guarantee a company result or job offer. Use the non-timed practice areas when you are learning a topic rather than simulating an assessment.

## Join contests and view campus standings

**Route:** `/contests`
**Search phrases:** contests | contest schedule | enter contest | contest rules | contest upsolving | Campus Arena | college leaderboard

Open Contests to see available rounds, filters, and campus standings. Read the rules and round status before entering. A contest arena may enforce timing and proctoring restrictions; AI coaching is locked while the round is live and may become available for post-round upsolving. The Campus Arena section shows college standings when entries are available. Empty standings mean there is no matching data to display yet. Follow the controls on the page to join or review a round; a finished contest can be inspected from its result or upsolve area.

## Track progress and spaced repetition

**Route:** `/progress`
**Search phrases:** progress page | practice analytics | activity history | topic mastery | spaced repetition | review schedule | due problems | achievement badges

Progress brings together practice activity, topic-level performance, achievements, and review reminders. Use the activity views to see when you practiced and open relevant problem history where provided. Spaced repetition schedules problems for later review; successful reviews use increasing intervals such as 3, 7, and 21 days. Open the due-review list to revisit a problem, then solve or review it to continue the cycle. Progress reflects activity recorded by PrismCode and may not include work done outside the site. Review suggestions are aids for planning, not a measure of your overall ability.

## Plan a study year with Year Planner

**Route:** `/year`
**Search phrases:** Year Planner | study calendar | plan a week | add a plan | add a habit | quarter goals | daily view | weekly view | share planner

Year Planner has year navigation, a “This week” control, week and day views, a calendar, a habits sidebar, quarter goals, and a sharing control. Select a week or date to open its details, then add or edit plans for that period. Add habits from the habits section and mark them complete for dates; habit visibility can be toggled on the calendar. Edit Q1–Q4 goals to record your quarterly focus. Adaptive Placement Plan controls appear when that plan is enabled. The Share action copies the planner URL. Planner changes are stored for your PrismCode browser account/session as configured by the site; do not use it as a substitute for an external calendar backup.

## Edit your profile and share credentials

**Route:** `/profile`
**Search phrases:** profile page | edit bio | change avatar | public profile | share profile | certificate | verified badge | verify certificate

Profile shows your account identity and recorded practice statistics. Use Edit Profile to change the public-facing fields that are available, such as your display details, bio, avatar, and links. Profile visibility controls whether your profile is public or private. Use the public-profile preview or copy-link control to inspect what others can see. Eligible learning tracks may offer certificates or skill badges; claim controls appear when you meet the track’s requirements. Certificate verification pages use a verification link or ID. Do not assume a certificate is available for every activity. Profile tools require sign-in; public profile and certificate verification routes can be opened without editing access.

## View the community leaderboard

**Route:** `/leaderboard`
**Search phrases:** leaderboard | rankings | top problem solvers | community standings | compare scores | active streaks

Leaderboard displays community ranking information, such as problem-solving totals and active streaks when those data are available. Use the listed profile links to learn more about public participants. Your appearance on the leaderboard depends on account visibility and recorded platform activity. Rankings are a snapshot of site activity, not a complete measure of coding skill. If the list is empty or does not show your latest work, confirm you are signed in and allow the page to refresh its data.

## Change appearance, privacy, and preferences

**Route:** `/settings`
**Search phrases:** settings | dark mode | light mode | change theme color | font size | font family | privacy visibility | live coach voice | adaptive plan

Settings lets you switch dark or light appearance, choose a color palette, adjust interface font size and typeface, select a Live Coach voice for new sessions, and manage available privacy preferences. The palette choices include Onyx, Frost, Copper, Crimson, and Dune. If the Adaptive Placement Plan is enabled, related target and pacing controls are available from settings and Year Planner. Profile visibility is also exposed through profile controls. Changes apply to the relevant PrismCode interface or account preference; refresh the page if a setting does not appear to update. Sign out from the account menu when using a shared device.

## Projects feature status

**Route:** `/projects`
**Search phrases:** projects page | guided projects | real world projects | project feature | where are projects

The Projects page is in development. It does not collect email addresses and it does not promise notifications or early access. To practice now, open Problems (`/problems`) for structured coding exercises, Role-Specific Workspaces (`/role-specific`) for focused frontend, backend, or SQL tasks, or the Code Editor (`/editor`) for custom code. The page will describe the feature as available only when project workspaces are actually ready.

## Privacy and data questions

**Route:** `/privacy`
**Search phrases:** privacy policy | data collection | what data is stored | delete data | cookies | local storage | subprocessors | privacy rights | privacy contact

The Privacy Policy (`/privacy`) describes information collection and use, subprocessors, cookies and local storage, privacy controls, retention, and rights. Read that page for the full, current policy wording. It lists `privacy@codearena.com` for privacy or data deletion requests and `support@codearena.com` for support. PrismCode AI Guide cannot inspect or change a user’s private account data or submit requests on your behalf.

## Terms of Service and acceptable use

**Route:** `/terms`
**Search phrases:** terms of service | terms and conditions | acceptable use | fair play rules | compiler rules | legal terms | contact legal

The Terms of Service (`/terms`) describes account rules, acceptable use, code execution, fair play, disclaimers, and other legal terms. Read the current Terms page for the complete and legally applicable wording. Its contact section lists `legal@codearena.com` for legal inquiries and `security@codearena.com` for security or DMCA reports. This guide is a navigation summary, not legal advice. During contests, interviews, or other timed assessments, follow the rules shown for that specific activity.

## Verify a certificate

**Route:** `/profile`
**Search phrases:** certificate verification | verify certificate | certificate ID | public credential | verify a badge | share credential

Eligible profile credentials may include certificates or verified skill badges. Open Profile (`/profile`) to find credentials associated with your account and use their verification or sharing controls when available. A public verification page opens from the credential’s verification link or certificate ID; the route format is `/verify/{certificate-id}`. Not every practice activity provides a certificate. PrismCode AI Guide cannot create, alter, or verify a credential on your behalf.

## Administrator tools

**Route:** `/admin`
**Search phrases:** admin dashboard | administrator | manage problems | edit problem catalog | manage learning paths | audit log | import problems

The Admin dashboard is restricted to accounts with the administrator role. Authorized administrators can manage problem drafts, preview and validate problem content, import or export problem data, review server status and audit events, and manage learning paths. Learning path changes can be saved as drafts, published, archived, reviewed in revision history, or restored as a draft. Publishing content changes what learners can see, so check the preview and validation messages before publishing. If `/admin` redirects or reports insufficient access, the signed-in account does not have the required role; the AI Guide cannot grant permissions.

## Code execution and common limits

**Route:** `/editor`
**Search phrases:** code will not run | execution limit | compiler quota | server run quota | runtime unavailable | compiler error | code timed out

Execution works differently by language. JavaScript and TypeScript use browser workers; Python uses Pyodide in WebAssembly; C, C++, Java, Rust, and Go use the backend’s isolated execution service when configured. Server-backed runs have daily limits that vary by account plan and reset at midnight UTC; the current limits are provided by PrismCode’s live configuration and may change. If a compiled-language run is unavailable, check your connection and try again later. If code fails, read the first compiler or runtime error, verify the selected language and file, and confirm required input is in the Input area. Do not paste secrets or personal information into code or prompts.

## Troubleshoot common issues

**Route:** `/dashboard`
**Search phrases:** site not loading | page is blank | progress not saved | no AI suggestions | AI not responding | cannot sign in | page not found

If a page is blank or data does not load, refresh once and check your network connection. If an action requires an account, sign in and reopen it. If progress appears missing, confirm you are using the same account and browser; locally saved editor drafts may exist only in the browser where they were created. If email links do not arrive, check the address and spam folder, then request a fresh link; email delivery depends on site configuration. If AI inline completion does not appear, wait briefly, keep typing, or use the editor’s longer-suggestion shortcut; local completions and snippets can still work while AI is unavailable. For a problem with a specific tool, include its page name and the action you took when asking the AI Guide.
