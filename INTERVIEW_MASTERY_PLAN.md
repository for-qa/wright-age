# 🎭 Playwright 100/100 Interview & Muscle-Memory Mastery Plan

> **Goal:** Eliminate every blind spot across Junior QA, Mid-Level SDET, Senior SDET, and Lead Automation Architect interviews—and turn passive reading into **automatic muscle memory** through active recall, spaced repetition, zero-escape re-queueing, and typed code drills.

---

## 1. Psychological & Learning Science Foundation

Why candidates fail interviews even after reading docs:
1. **Illusion of Competence (Passive Recognition vs. Active Recall):** Recognizing a multiple-choice answer is 3× weaker than producing the answer from a blank mind.
   - **Solution:** *Active Recall Mode ("Speak Aloud Before Revealing Options")* hides MCQ options until the candidate forms an answer mentally or aloud.
2. **Spacing & Leitner Mastery (3-Streak Muscle Memory):** Answering a question right once is luck/short-term memory.
   - **Solution:** Every question progresses through **4 Mastery Boxes** persisted in `localStorage`:
     - `Box 0`: Unseen or Missed (highest drill priority)
     - `Box 1`: 1× Correct (Learning)
     - `Box 2`: 2× Consecutive Correct (Reinforcing)
     - `Box 3`: 3× Consecutive Correct (**Muscle Memory Locked 🔒**)
   - A wrong answer resets streak to `0` and flags the question for immediate re-drilling.
3. **Zero-Escape Re-Queue Loop:** Finishing a quiz while leaving wrong answers unmastered reinforces failure.
   - **Solution:** In **Drill Gym (`/drill`)**, any missed question is automatically re-queued **3 cards later** inside the same session until answered correctly.
4. **Motor / Syntax Muscle Memory (Typed Code Drills):** Live-coding interviews fail candidates who forget `Promise.all` order, `frameLocator` chaining, `{ scope: 'worker' }`, or `ControlOrMeta`.
   - **Solution:** **30+ Interactive Type-the-Code Drills** where the candidate writes the exact Playwright snippet from memory, validated against normalized patterns with progressive hints.
5. **Interview Pressure Inoculation:** Timed rounds, strict think-aloud framing, and behavioral STAR scripts reduce cognitive freeze.

---

## 2. Complete 20-Topic Curriculum Matrix (Zero Blind Spots)

### Phase 1–5: Core Production Playwright (Topics 1–10)
1. **Why Playwright in 2026** (`pw-why-playwright.html`) — WebSocket/CDP vs WebDriver, flakiness stats, migration trade-offs
2. **Setup & First Test** (`pw-setup-first-test.html`) — CLI, bundled browsers, `playwright.config.ts`, Sauce Demo
3. **Locator Strategies** (`pw-locators.html`) — `getByRole` hierarchy, `.filter()`, strict mode, `.or()`/`.and()`, auto Shadow DOM
4. **Auto-Wait & Web-First Assertions** (`pw-auto-wait.html`) — 5 actionability checks, retrying `expect()`, `expect.poll()`, `.toPass()`, `networkidle` warning
5. **Page Object Model** (`pw-page-object-model.html`) — 3-layer architecture (Test / Flow / Page + Components)
6. **API Testing & Hybrid Workflows** (`pw-api-hybrid.html`) — `request` fixture, `storageState` setup project, `localStorage`/`sessionStorage` JWT gotcha, factories
7. **Network Interception & Mocking** (`pw-network-mocking.html`) — `page.route()` fulfill/fetch+modify/abort, HAR, offline mode, retry simulation
8. **Visual & Mobile Testing** (`pw-visual-mobile.html`) — `toHaveScreenshot()`, dynamic masking, `devices`, Docker Linux parity, Aria Snapshots note
9. **Debugging with Trace Viewer** (`pw-trace-debugging.html`) — `--debug`, `--ui`, `page.pause()`, `PWDEBUG`, `on-first-retry`, CI trace artifacts
10. **CI/CD & Parallel Execution** (`pw-ci-parallel.html`) — GitHub Actions, workers, `--shard`, `blob` + `merge-reports`, native `{ tag }`, Docker version parity

### Phase 6–7: Internals, Edge Cases & Senior SDET (Topics 11–16)
11. **Browser, Contexts & Strict Mode** (`pw-browser-contexts.html`) — Hierarchy, 5ms isolation, multi-user contexts, tabs/popups, `Promise.all()`, `beforeAll` per worker
12. **iframes, Shadow DOM, Files & Dialogs** (`pw-dom-edge-cases.html`) — Stripe/nested `frameLocator()`, open vs closed Shadow DOM, `setInputFiles(Buffer)`, downloads, `dialog` deadlock, tables
13. **Custom Fixtures & Worker Isolation** (`pw-fixtures-advanced.html`) — `base.extend()` DI vs hooks, teardown after `use()`, `{ scope: 'worker' }`, `parallelIndex`, `{ auto: true }`, `{ option: true }`, `mergeTests()`, `test.step()`
14. **Modern Playwright: Clock, Aria & A11y** (`pw-modern-features.html`) — `page.clock`, `toMatchAriaSnapshot()`, `@axe-core/playwright`, GraphQL `operationName`, `page.routeWebSocket()`, `expect.poll`/`toPass`
15. **Framework Design & Architecture** (`pw-framework-design.html`) — Test pyramid, enterprise layout, `eslint-plugin-playwright`, data isolation, `grepInvert` prod safety, quarantine SLA, Strangler Fig
16. **Ultimate Interview Q&A & Bug-Hunt Lab** (`pw-interview-bank.html`) — 12 expandable Q&A drills, 8 Spot-the-Bug challenges, live-coding blueprints, 60-second cheatsheet

### Phase 8: 100% Coverage Expansion (Topics 17–20 — New!)
17. **Component Testing, Electron, Emulation & Multi-Language Bindings** (`pw-component-electron-ct.html`)
    - `@playwright/experimental-ct-react` tradeoffs vs E2E
    - Electron desktop automation (`_electron.launch()`)
    - Permissions, Geolocation, Clipboard, Timezone/Locale, ColorScheme & Reduced Motion emulation
    - **TypeScript vs Python (`pytest-playwright`) vs Java vs C# (.NET)** exact API translation table
18. **Advanced Auth, SSO/OAuth, OTP & Security Boundaries** (`pw-auth-security-advanced.html`)
    - OAuth2/OIDC SSO flows, MFA/OTP & email magic-link verification via API
    - `sessionStorage` injection via `addInitScript()`, Basic Auth (`httpCredentials`), client TLS certificates
    - Multi-role RBAC permission matrices & CSRF/SameSite cookies, staging CAPTCHA handling ethics
19. **TypeScript Async & Live-Coding Drills for SDETs** (`pw-ts-live-coding.html`)
    - Async traps: `Array.map(async ...)` vs `for...of`, `Promise.all` vs `allSettled` vs `race`, floating promises
    - 10 end-to-end live-coding scenarios with full typed solutions (infinite scroll, sort order check, autocomplete debounce, CSV download parse, multi-user chat, custom API poller, optimistic UI rollback, etc.)
20. **Interview Psychology, Behavioral STAR & Whiteboard Rounds** (`pw-behavioral-system-rounds.html`)
    - Think-Aloud Protocol under live-coding stress, recovering from bugs without panicking
    - 6 SDET Behavioral STAR scripts (prod bug escape, pushing `data-testid`, CI speedup ROI, rejecting 100% E2E dogma, handling release blockers, mentoring juniors)
    - Spoken-word Whiteboard System Design rubric

---

## 3. Clean Architecture Extensions (`src/`)

- **Core (`src/core/`):**
  - `entities/QuestionMastery.ts` — `MasteryRecord`, `MasteryBox (0 | 1 | 2 | 3)`, `CodeDrill`
  - `repositories/IMasteryRepository.ts` — persistence abstraction for question mastery + completed code drills
  - `use-cases/MuscleMemoryDrillUseCase.ts` — prioritizes Box 0/1/2 before Box 3, computes global muscle-memory stats, evaluates code drill submissions with normalization & hint feedback
- **Data (`src/data/`):**
  - `repositories/LocalStorageMasteryRepo.ts` — persists mastery under `pw-question-mastery` and code drills under `pw-code-drills`
  - `static/code-drills.ts` — **30+ interactive Type-the-Code Playwright muscle-memory drills** across Locators, Waits, Contexts, Edge Cases, Fixtures, Mocking, Clock, and CI
  - `static/topics.ts` & `static/quiz-data.ts` — expanded to **20 topics** and **560+ quiz questions**
- **Presentation (`src/presentation/`):**
  - `store/masteryStore.ts` — Zustand store synced with `LocalStorageMasteryRepo`
  - `pages/DrillGymPage.tsx` (`/drill`) — **Muscle-Memory Drill Gym** featuring:
    1. **MCQ Leitner + Zero-Escape Re-Queue Mode** (with optional **Active-Recall Blind Mode** where you think/speak before revealing options)
    2. **Type-the-Code Playwright Syntax Lab** (write real Playwright code from memory, check against accepted patterns, reveal hints or model solution, lock into muscle memory)
    3. **Weak-Spot Filter** (drill only Box 0/1 questions or a specific category)
  - `pages/HomePage.tsx` — Live **Muscle Memory %** + **Code Drills %** dashboard alongside Topic Completion %, plus quick-launch buttons for **Drill Gym (`/drill`)**, **Mock Interview (`/interview`)**, and **Q&A Bug Lab**
  - `pages/MockInterviewPage.tsx` & `QuizSection.tsx` — Automatically feed every quiz answer into `masteryStore` so all practice strengthens your Leitner Muscle-Memory boxes!

---

## 4. Verification Checklist
- [ ] All 20 HTML topics validate: every `<nav>` `href` matches a section `id`, and every `quiz-data.ts` `section` matches an HTML `id`.
- [ ] `npm run build` (`tsc -b && vite build`) passes with zero TypeScript errors.
- [ ] `npm test` (`vitest run`) passes all unit tests including `MuscleMemoryDrillUseCase.test.ts` and `BuildMockInterviewUseCase.test.ts`.
- [ ] `npm run test:e2e` (`playwright test`) passes all E2E tests including `/drill` (Active Recall, Re-queue, and Code Drill typing) and Topics 17–20.
