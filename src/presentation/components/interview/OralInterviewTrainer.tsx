import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { handleCodeTextareaKeyDown } from '../../utils/codeEditorShortcuts';
import {
  IconBookOpen,
  IconCheckCircle,
  IconClock,
  IconEye,
  IconTrophy,
} from '../icons/AppIcons';

interface OralPrompt {
  readonly id: string;
  readonly tag: string;
  readonly title: string;
  readonly question: string;
  readonly signals: readonly string[];
  readonly blueprint: string;
}

const ORAL_PROMPTS: readonly OralPrompt[] = [
  {
    id: 'oral-whiteboard',
    tag: 'System Design',
    title: '300-Test CI Framework Architecture',
    question:
      'Whiteboard Prompt: Design a scalable Playwright TypeScript architecture for 300 e-commerce tests running across 16 parallel CI runners under 6 minutes.',
    signals: [
      'Separate Spec (what) -> Flow (multi-page) -> Page/Component (lazy Locators)',
      'Auth setup project generating role-specific storageState + parallelIndex worker isolation',
      'API Arrange seeding (request fixture / factories) to avoid slow UI setup',
      'CI matrix with --shard + --reporter=blob -> merge-reports + trace on-first-retry',
      'Clear test pyramid boundaries + forbidOnly: !!process.env.CI + ESLint await guards',
    ],
    blueprint:
      'Start from the 5-step rubric: (1) Boundaries — push unit/tax permutations to Vitest and API schemas to request tests, keeping E2E for core journeys. (2) Repo layers — specs -> flows -> pages/components with strict ESLint rules (missing-playwright-await). (3) Auth & Isolation — auth.setup.ts generates storageState per role once, workers use parallelIndex accounts or API-seeded IDs. (4) CI topology — 4 shards x 4 workers with Docker tag matched to @playwright/test, blob reporter + merge-reports, forbidOnly enabled. (5) Telemetry — trace: on-first-retry and JSON reporter tracking flaky rate < 1%.',
  },
  {
    id: 'oral-flake-triage',
    tag: 'Live Debugging',
    title: 'Passes Locally, Flakes 30% in Linux CI',
    question:
      'Diagnostic Prompt: A checkout spec passes 100% locally on macOS, yet fails intermittently ~30% of the time in GitHub Actions Linux CI. Walk through your exact triage sequence aloud.',
    signals: [
      'Inspect uploaded CI trace.zip timeline, before/after DOM snapshots, and Network tab first',
      'Check async races (missing await, non-retrying textContent(), missing Promise.all on navigation/popups)',
      'Audit parallel worker state collisions when multiple CI workers touch shared user carts',
      'Compare OS differences (Linux Docker fonts/anti-aliasing for screenshots, slower CI CPU)',
      'Reject waitForTimeout() or { force: true } band-aids; explain deterministic signal fix',
    ],
    blueprint:
      'Step 1: Download the failed run trace.zip and open Trace Viewer (never guess blindly). Step 2: Scrub to the failing action frame — check whether a spinner overlay blocked click (receivable check), an API returned 500/slow in Network, or an unhandled console error fired. Step 3: Check if parallel workers mutated shared test data or if a point-in-time read (isVisible/textContent) raced async rendering. Step 4: If visual, pin official Playwright Docker image with animations disabled. Fix the root sync point and verify via --repeat-each=10.',
  },
  {
    id: 'oral-star-impact',
    tag: 'Behavioral STAR',
    title: 'Cutting CI Runtime & Flaky Tests',
    question:
      'STAR Prompt: Tell me about a time you turned around a slow or flaky automation suite and drove measurable engineering impact.',
    signals: [
      'Quantified Baseline (e.g., ~40–45m sequential CI runtime, 20%+ intermittent failures)',
      'Concrete Technical Actions (eliminated sleeps, API storageState setup, CI sharding)',
      'Clear Before -> After Metrics (e.g., 45m -> 5m CI, flake rate dropped below 1%)',
      'Engineering Trade-offs (PR @smoke gate vs full nightly regression, trace storage balance)',
      'Preventative Guardrails (ESLint playwright plugin + 7-day flake quarantine SLA)',
    ],
    blueprint:
      'Situation: Our legacy checkout suite ran ~45 minutes per PR with ~23% transient failures, causing devs to ignore red CI. Task: Bring PR feedback under 8 minutes and restore merge trust. Action: Migrated flaky journeys incrementally via Strangler Fig to Playwright, replaced UI logins in beforeEach with API storageState setup, eliminated fixed waits with web-first assertions, and enabled 4 CI shards with blob merge-reports. Result: CI dropped from 45m to ~5m, flake rate fell below 1%, and we locked in ESLint missing-await checks plus JSON retry alerts.',
  },
  {
    id: 'oral-pyramid-conflict',
    tag: 'Leadership',
    title: 'Aligning Engineering on Test Pyramid Scope',
    question:
      'Collaboration Prompt: An engineering lead asks QA to automate 80 backend pricing permutations through full browser E2E specs in Playwright. How do you respond?',
    signals: [
      'Align on shared goal first (catching billing regressions fast without CI bottlenecks)',
      'Present runtime math (~4s/browser test vs ~2ms/unit test = minutes wasted per PR)',
      'Propose layered coverage: unit tests for tax math, Playwright request/route for edge UI',
      'Keep 1–2 real browser smoke journeys proving UI wiring to the backend calculation',
      'Stay constructive and data-driven without escalating or blaming',
    ],
    blueprint:
      'Acknowledge the underlying goal—zero pricing bugs in production—then walk through the execution math: running 80 browser permutations adds ~5–10 minutes of redundant Chromium spin-up per PR. Propose covering all 80 tax/discount boundary permutations in fast unit/API contract suites running in <2 seconds, while keeping 2 Playwright browser tests (full checkout happy path + mocked payment/promo error state) to verify end-to-end UI rendering cleanly.',
  },
  {
    id: 'oral-postmortem',
    tag: 'Ownership',
    title: 'Production Escape Blameless Post-Mortem',
    question:
      'Accountability Prompt: A critical checkout bug reached production even though Playwright CI stayed green. How do you explain what happened and prevent repeats?',
    signals: [
      'Blameless ownership without deflecting responsibility onto developers or PMs',
      'Identify the concrete gap (e.g., over-mocked route payload hiding API schema drift, or missing mobile Safari project)',
      'Explain immediate verification and new systemic guard added to CI',
      'Balance mock isolation with real staging/contract validation (e.g., HAR refresh / Zod schema checks)',
      'Document and share preventive checklist across engineering squads',
    ],
    blueprint:
      'Own the coverage gap transparently: CI stayed green because our spec mocked POST /api/checkout with an outdated fixture payload while backend renamed a required field. Immediate fix: added an API schema/contract test verifying real response shapes alongside a hybrid staging smoke test that hits the real checkout endpoint without mocks, plus automated alerts on stale HAR/mock drift.',
  },
];

const CADENCE_SECONDS = 90;

export function OralInterviewTrainer() {
  const [selectedId, setSelectedId] = useState<string>(ORAL_PROMPTS[0].id);
  const [checkedSignals, setCheckedSignals] = useState<Record<string, boolean[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [showBlueprint, setShowBlueprint] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(CADENCE_SECONDS);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  const prompt = ORAL_PROMPTS.find((p) => p.id === selectedId) ?? ORAL_PROMPTS[0];
  const activeChecks = checkedSignals[prompt.id] ?? prompt.signals.map(() => false);
  const hitCount = activeChecks.filter(Boolean).length;

  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft]);

  const toggleSignal = (idx: number) => {
    setCheckedSignals((prev) => {
      const current = prev[prompt.id] ?? prompt.signals.map(() => false);
      const next = current.map((val, i) => (i === idx ? !val : val));
      return { ...prev, [prompt.id]: next };
    });
  };

  let rubricVerdict = 'Practice hitting at least 4 of 5 Senior Signals aloud.';
  if (hitCount >= 4) {
    rubricVerdict = 'Strong Lead/Senior Signal — structured, metrics-driven, and trade-off aware.';
  } else if (hitCount >= 2) {
    rubricVerdict = 'Solid Baseline — sharpen specific Playwright APIs, metrics, or trade-offs.';
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <section className="oral-trainer" aria-label="Oral STAR & Whiteboard Prep">
      <div className="sandbox-scenario-pills" role="tablist" aria-label="Behavioral and design prompts">
        {ORAL_PROMPTS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === prompt.id}
            className={`sandbox-scenario-pill${item.id === prompt.id ? ' is-selected' : ''}`}
            onClick={() => {
              setSelectedId(item.id);
              setShowBlueprint(false);
              setTimerRunning(false);
              setSecondsLeft(CADENCE_SECONDS);
            }}
          >
            <span>{idx + 1}. {item.title}</span>
          </button>
        ))}
      </div>

      <div className="oral-card">
        <div className="sandbox-scenario-header">
          <span className="quiz-topic-pill">{prompt.tag}</span>
          <div className="interview-bar-group">
            <span className={`interview-timer-badge ui-inline-stat${secondsLeft === 0 ? ' is-expired' : ''}`}>
              <IconClock size={13} />
              <span>{mins}:{secs}</span>
            </span>
            <button
              type="button"
              className="interview-pill-btn"
              onClick={() => setTimerRunning((r) => !r)}
            >
              {timerRunning ? 'Pause 90s' : 'Start 90s Timer'}
            </button>
            <button
              type="button"
              className="interview-pill-btn"
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(CADENCE_SECONDS);
              }}
            >
              Reset
            </button>
          </div>
        </div>

        <h2 style={{ margin: '0.4rem 0 0.5rem', fontSize: '1.15rem' }}>{prompt.question}</h2>

        <label htmlFor="oral-outline-notes" className="visually-hidden">
          STAR or whiteboard outline notes
        </label>
        <textarea
          id="oral-outline-notes"
          className="code-drill-textarea"
          rows={4}
          placeholder="Outline your STAR metrics or 5 whiteboard layers here before speaking aloud (90s target)..."
          value={notes[prompt.id] ?? ''}
          onChange={(e) => setNotes((prev) => ({ ...prev, [prompt.id]: e.target.value }))}
          onKeyDown={(e) =>
            handleCodeTextareaKeyDown(e, notes[prompt.id] ?? '', (val) =>
              setNotes((prev) => ({ ...prev, [prompt.id]: val })),
            )
          }
        />

        <div className="oral-checklist">
          <div className="oral-checklist-header">
            <span className="ui-inline-stat" style={{ marginBottom: 0 }}>
              {hitCount >= 4 ? <IconTrophy size={15} style={{ color: 'var(--green)' }} /> : <IconCheckCircle size={15} />}
              <span>Interviewer Signal Rubric ({hitCount} / {prompt.signals.length} covered)</span>
            </span>
            <span className="oral-verdict">{rubricVerdict}</span>
          </div>
          <div className="oral-signal-list">
            {prompt.signals.map((sig, idx) => (
              <label key={sig} className="oral-signal-item">
                <input
                  type="checkbox"
                  checked={!!activeChecks[idx]}
                  onChange={() => toggleSignal(idx)}
                />
                <span>{sig}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="code-drill-actions">
          <button
            type="button"
            className="quiz-shuffle-btn ui-inline-btn"
            onClick={() => setShowBlueprint((s) => !s)}
          >
            <IconEye size={13} />
            <span>{showBlueprint ? 'Hide Senior Model Answer' : 'Reveal Senior Model Answer'}</span>
          </button>
          <Link
            to="/pages/pw-behavioral-system-rounds.html"
            className="interview-lab-link ui-inline-link"
          >
            <IconBookOpen size={14} />
            <span>Read Full STAR &amp; Whiteboard Guide →</span>
          </Link>
        </div>

        {showBlueprint && (
          <div className="quiz-example" style={{ marginTop: '0.85rem' }}>
            <span className="quiz-example-label">Model Lead SDET Spoken Structure:</span>
            <div className="quiz-exp-text" style={{ marginTop: '0.35rem' }}>{prompt.blueprint}</div>
          </div>
        )}
      </div>
    </section>
  );
}
