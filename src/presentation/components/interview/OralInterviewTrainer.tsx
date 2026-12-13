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
      'Whiteboard Prompt: Design a Playwright TypeScript setup for 300 e-commerce tests that runs across 16 CI runners in under 6 minutes.',
    signals: [
      'Split layers cleanly: Specs (what to test) -> Flows (user journeys) -> Pages/Components (locators)',
      'Log in once in an auth setup project, save storageState per role, and isolate worker accounts via parallelIndex',
      'Seed cart/order test data with API calls (request fixture) instead of slow UI setup clicks',
      'Run CI across shards with --shard and --reporter=blob, merge reports, and save traces on first retry',
      'Keep unit/math checks in unit tests, block test.only in CI (forbidOnly), and lint for missing awaits',
    ],
    blueprint:
      'Cover these 5 parts step by step: (1) Test scope — run tax and pricing math in fast unit tests and API checks with request, keeping browser tests for key user journeys. (2) Folder layers — separate specs, multi-page flows, and Page Objects, guarded by ESLint rules like missing-playwright-await. (3) Auth & isolation — sign in once via auth.setup.ts to save storageState, and give each parallel worker its own account or API-created data. (4) CI setup — split into 4 shards × 4 workers in the matching Playwright Docker image, combine blob reports, and block .only commits with forbidOnly. (5) Debugging — keep trace set to on-first-retry and track flaky test rates under 1%.',
  },
  {
    id: 'oral-flake-triage',
    tag: 'Live Debugging',
    title: 'Passes Locally, Flakes 30% in Linux CI',
    question:
      'Debug Prompt: A checkout test passes 100% on your MacBook, yet fails ~30% of the time in GitHub Actions Linux CI. Walk through how you debug it.',
    signals: [
      'Open the failed CI trace.zip first to check the timeline, before/after screenshots, and Network tab',
      'Look for timing bugs: a missing await, a one-shot textContent() read, or clicking before waitForResponse/Promise.all',
      'Check if parallel CI workers are editing the same shared user or cart at the same time',
      'Check Linux vs macOS differences (CI slower CPU, Docker fonts/rendering for screenshots)',
      'Avoid waitForTimeout() or { force: true } shortcuts; fix the real waiting condition instead',
    ],
    blueprint:
      'Step 1: Open the failed trace.zip in Trace Viewer instead of guessing. Step 2: Scrub to the failing step—see if a loading spinner covered the button, if an API timed out in Network, or if a console error appeared. Step 3: Check whether parallel workers shared test data, or if textContent()/isVisible() ran before data loaded. Step 4: For visual diffs, run in the official Playwright Docker image and turn off animations. Fix the root cause and stress-test it with --repeat-each=10.',
  },
  {
    id: 'oral-star-impact',
    tag: 'Behavioral STAR',
    title: 'Cutting CI Runtime & Flaky Tests',
    question:
      'STAR Prompt: Tell me about a time you fixed a slow or flaky test suite and made a clear impact on your team.',
    signals: [
      'Give a real starting point (for example, ~45 min sequential CI runs and 20%+ random failures)',
      'Share concrete engineering fixes (removed sleeps, switched to API storageState login, added CI sharding)',
      'Give clear before-and-after results (such as 45m down to 5m CI, and flake rate under 1%)',
      'Explain practical trade-offs (fast @smoke check on every PR vs full nightly suite, keeping traces only on retry)',
      'Mention long-term habits (ESLint rules and a 7-day fix-or-quarantine rule for flaky tests)',
    ],
    blueprint:
      'Situation: Our legacy checkout suite took ~45 minutes per PR with ~23% random failures, so developers started ignoring red builds. Task: Cut PR wait time under 8 minutes and rebuild trust in CI. Action: Moved flaky tests over piece by piece to Playwright, replaced slow UI logins with saved storageState files, replaced fixed sleeps with retrying assertions, and split runs across 4 CI shards. Result: CI dropped from 45 minutes to ~5 minutes, flakiness fell under 1%, and ESLint caught missing awaits before code even merged.',
  },
  {
    id: 'oral-pyramid-conflict',
    tag: 'Leadership',
    title: 'Aligning Engineering on Test Pyramid Scope',
    question:
      'Teamwork Prompt: An engineering lead asks QA to test 80 backend pricing rules through full Playwright browser specs. How do you handle it?',
    signals: [
      'Agree on the shared goal first: catch every pricing bug without slowing down deploys',
      'Show simple speed math (~4s per browser test vs ~2ms per unit test adds huge CI delays)',
      'Suggest smarter layers: unit/API tests check all 80 math rules, while page.route() tests UI error states',
      'Keep 1–2 full browser tests to prove the real checkout UI connects properly to pricing',
      'Keep the tone helpful and data-driven rather than defensive',
    ],
    blueprint:
      'Start by agreeing on the goal—zero pricing bugs in production—then walk through the time cost: running 80 full browser tests adds 5–10 minutes of redundant browser startup on every PR. Suggest testing all 80 tax and discount rules in fast unit/API tests that finish in under 2 seconds, while keeping 2 Playwright browser tests (normal checkout + mocked error state) to make sure the real UI displays prices right.',
  },
  {
    id: 'oral-postmortem',
    tag: 'Ownership',
    title: 'Production Escape Blameless Post-Mortem',
    question:
      'Ownership Prompt: A serious checkout bug reached production even though Playwright CI stayed green. How do you explain what happened and prevent it next time?',
    signals: [
      'Own the test gap openly without blaming developers or product managers',
      'Pinpoint what slipped through (for example, an outdated API mock hid a backend field rename, or Safari was skipped)',
      'Explain both the immediate fix and the permanent CI check you added',
      'Balance mocked speed tests with real unmocked staging checks or API schema validation',
      'Share the short checklist with the rest of the team so other squads avoid the same gap',
    ],
    blueprint:
      'Own the gap clearly: CI stayed green because our test mocked POST /api/checkout with an old JSON response, even after the backend renamed a required field. Immediate fix: added an unmocked staging smoke test for checkout plus an API contract test against the real backend, and set up alerts when recorded HAR/mock files go stale.',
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

  let rubricVerdict = 'Try to hit at least 4 of the 5 points out loud.';
  if (hitCount >= 4) {
    rubricVerdict = 'Strong Lead/Senior Signal — clear, metric-backed, and practical.';
  } else if (hitCount >= 2) {
    rubricVerdict = 'Good Start — add a few specific APIs, numbers, or trade-offs.';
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

      <div key={prompt.id} className="oral-card tab-panel-animate">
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
          placeholder="Jot down quick STAR bullet points or your 5 design steps before speaking out loud (aim for 90s)..."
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
