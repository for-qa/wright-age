import { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  PlaywrightSandboxRuntime,
  runSandboxScript,
} from '../../core/sandbox/playwrightRuntime';
import { handleCodeTextareaKeyDown } from '../utils/codeEditorShortcuts';
import type { SandboxRunResult, SandboxScenario } from '../../core/sandbox/sandboxTypes';
import { sandboxScenarios } from '../../data/static/sandbox-scenarios';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import {
  IconBookOpen,
  IconCheckCircle,
  IconFlask,
  IconLightbulb,
  IconPlay,
  IconTarget,
  IconXCircle,
  IconZap,
} from '../components/icons/AppIcons';
import {
  PracticeStoreApp,
  type PracticeStoreHandle,
} from '../components/sandbox/PracticeStoreApp';

function ScenarioSidebar({
  selectedId,
  passedIds,
  onSelect,
}: Readonly<{
  selectedId: string;
  passedIds: readonly string[];
  onSelect: (scenario: SandboxScenario) => void;
}>) {
  return (
    <div className="sandbox-scenario-pills" role="tablist" aria-label="Sandbox scenarios">
      {sandboxScenarios.map((sc) => {
        const isPassed = passedIds.includes(sc.id);
        const isSelected = sc.id === selectedId;
        return (
          <button
            key={sc.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            className={`sandbox-scenario-pill${isSelected ? ' is-selected' : ''}`}
            onClick={() => onSelect(sc)}
          >
            <span>{isPassed ? <IconCheckCircle size={14} /> : <IconFlask size={14} />}</span>
            <span>{sc.title}</span>
          </button>
        );
      })}
    </div>
  );
}

function SandboxLogsPanel({ result }: Readonly<{ result: SandboxRunResult | null }>) {
  if (!result) {
    return (
      <div className="sandbox-logs-empty">
        Click <strong>Run Test</strong> to run real Playwright locators, auto-waits, and assertions
        directly against the live Practice Store.
      </div>
    );
  }

  return (
    <div className="sandbox-logs-panel" aria-live="polite">
      <div className={`sandbox-run-banner ${result.passed ? 'is-pass' : 'is-fail'}`}>
        <span className="ui-inline-stat" style={{ justifyContent: 'flex-start', marginBottom: 0 }}>
          {result.passed ? <IconCheckCircle size={15} /> : <IconXCircle size={15} />}
          <span>{result.passed ? 'PASSED' : 'FAILED'}</span>
        </span>
        <span>{result.durationMs}ms</span>
      </div>
      <ul className="sandbox-log-list">
        {result.logs.map((entry) => (
          <li key={entry.id} className={`sandbox-log-item is-${entry.status}`}>
            <span className="sandbox-log-step">{entry.step}</span>
            <span className="sandbox-log-msg">{entry.message}</span>
            {entry.durationMs !== undefined && (
              <span className="sandbox-log-time">{entry.durationMs}ms</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function highlightTargetElement(el: HTMLElement | null) {
  if (!el) return;
  const prevOutline = el.style.outline;
  const prevOffset = el.style.outlineOffset;
  el.style.outline = '2.5px solid #2EAD33';
  el.style.outlineOffset = '2px';
  window.setTimeout(() => {
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOffset;
  }, 650);
}

function resolveInitialScenario(searchParams: URLSearchParams): SandboxScenario {
  const scenarioId = searchParams.get('scenario');
  const topicFile = searchParams.get('topic');
  return (
    (scenarioId && sandboxScenarios.find((s) => s.id === scenarioId)) ||
    (topicFile && sandboxScenarios.find((s) => s.topicFile === topicFile)) ||
    sandboxScenarios[0]
  );
}

export function SandboxPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialScenario = useMemo(() => resolveInitialScenario(searchParams), [searchParams]);
  const [selectedId, setSelectedId] = useState<string>(initialScenario.id);
  const [code, setCode] = useState<string>(initialScenario.starterCode);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [result, setResult] = useState<SandboxRunResult | null>(null);
  const [passedIds, setPassedIds] = useState<string[]>([]);

  const storeMountRef = useRef<HTMLDivElement>(null);
  const storeHandleRef = useRef<PracticeStoreHandle>(null);
  const runtimeRef = useRef<PlaywrightSandboxRuntime | null>(null);

  const activeScenario = useMemo(
    () => sandboxScenarios.find((s) => s.id === selectedId) ?? sandboxScenarios[0],
    [selectedId],
  );

  const selectScenario = useCallback((sc: SandboxScenario) => {
    setSelectedId(sc.id);
    setCode(sc.starterCode);
    setShowHint(false);
    setResult(null);
    setSearchParams({ scenario: sc.id }, { replace: true });
    storeHandleRef.current?.resetStore();
  }, [setSearchParams]);

  const handleRun = useCallback(async () => {
    if (isRunning || !storeMountRef.current) return;
    setIsRunning(true);
    setResult(null);

    storeHandleRef.current?.resetStore();
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

    const runtime = new PlaywrightSandboxRuntime({
      root: storeMountRef.current,
      onHighlight: highlightTargetElement,
      onClockAdvance: (secs) => storeHandleRef.current?.advanceClock(secs),
      onResetClock: () => storeHandleRef.current?.resetClock(),
    });
    runtimeRef.current = runtime;

    const runRes = await runSandboxScript(code, runtime);
    setResult(runRes);
    if (runRes.passed) {
      setPassedIds((prev) => (prev.includes(activeScenario.id) ? prev : [...prev, activeScenario.id]));
    }
    setIsRunning(false);
  }, [activeScenario.id, code, isRunning]);

  return (
    <div className="home-container home-canvas">
      <div className="site-constrain">
        <TopBar mode="home" />
        <main id="main-content" className="home-wrap home-board sandbox-page animate-page-enter">
          <div className="interview-top-row">
            <Link to="/" className="tb-back" style={{ display: 'inline-flex' }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"></path><path d="m12 19-7-7 7-7"></path></svg>
              <span>Back to Topics</span>
            </Link>
            <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Link to="/drill" className="interview-lab-link ui-inline-link">
                <IconZap size={14} />
                <span>Drill Gym →</span>
              </Link>
              <Link to="/interview" className="interview-lab-link ui-inline-link">
                <IconTarget size={14} />
                <span>Mock Interview →</span>
              </Link>
            </div>
          </div>

          <h1 className="ui-page-heading">
            <IconFlask size={26} className="ui-heading-icon" />
            <span>Live Playwright Sandbox</span>
          </h1>
          <p>
            Runs right inside your browser (works identically on the web and in the installed app,
            even offline). Practice real Playwright code—locators, strict mode, auto-waiting,{' '}
            <code>page.route()</code>, <code>frameLocator()</code>, Shadow DOM, and{' '}
            <code>page.clock</code>—against a live mini store.
          </p>

          <ScenarioSidebar
            selectedId={activeScenario.id}
            passedIds={passedIds}
            onSelect={selectScenario}
          />

          <div className="sandbox-split-grid">
            <section key={activeScenario.id} className="sandbox-editor-pane tab-panel-animate" aria-label="Playwright script editor">
              <div className="sandbox-scenario-header">
                <span className="quiz-topic-pill">{activeScenario.category}</span>
                <Link
                  to={`/pages/${activeScenario.topicFile}`}
                  className="interview-lab-link ui-inline-link"
                  style={{ fontSize: '12px' }}
                >
                  <IconBookOpen size={13} />
                  <span>Lesson →</span>
                </Link>
              </div>
              <h2 style={{ margin: '0.25rem 0 0.4rem', fontSize: '1.15rem' }}>
                {activeScenario.title}
              </h2>
              <p style={{ color: 'var(--ink2)', fontSize: '13px', margin: '0 0 0.75rem' }}>
                {activeScenario.description}
              </p>

              <label htmlFor="sandbox-code-editor" className="visually-hidden">
                Playwright sandbox code editor
              </label>
              <textarea
                id="sandbox-code-editor"
                className="code-drill-textarea sandbox-editor-textarea"
                rows={9}
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => handleCodeTextareaKeyDown(e, code, setCode, () => void handleRun())}
              />
              <div className="editor-shortcut-hint">Tab to indent · Ctrl/Cmd + Enter to run</div>

              <div className="code-drill-actions">
                <button
                  type="button"
                  className="quiz-shuffle-btn ui-inline-btn"
                  disabled={isRunning}
                  onClick={() => void handleRun()}
                >
                  <IconPlay size={12} />
                  <span>{isRunning ? 'Running...' : 'Run Test'}</span>
                </button>
                <button
                  type="button"
                  className="interview-pill-btn"
                  onClick={() => {
                    storeHandleRef.current?.resetStore();
                    setResult(null);
                  }}
                >
                  Reset Store
                </button>
                <button
                  type="button"
                  className="interview-pill-btn ui-inline-btn"
                  onClick={() => setShowHint((h) => !h)}
                >
                  <IconLightbulb size={13} />
                  <span>{showHint ? 'Hide Hint' : 'Hint'}</span>
                </button>
                <button
                  type="button"
                  className={`interview-pill-btn ui-inline-btn${showRules ? ' is-active' : ''}`}
                  onClick={() => setShowRules((r) => !r)}
                >
                  <IconBookOpen size={13} />
                  <span>{showRules ? 'Hide Rules' : 'Writing Rules'}</span>
                </button>
                <button
                  type="button"
                  className="interview-pill-btn"
                  onClick={() => setCode(activeScenario.solutionCode)}
                >
                  Load Solution
                </button>
              </div>

              {showHint && (
                <div className="note note-info" style={{ marginTop: '0.75rem' }}>
                  <span className="note-i">i</span>
                  <p>{activeScenario.hint}</p>
                </div>
              )}

              {showRules && (
                <div className="note note-tip" style={{ marginTop: '0.75rem' }}>
                  <span className="note-i">R</span>
                  <div>
                    <p>
                      <strong>Quick Writing Rules:</strong> Use <code>await</code> before every click, fill, goto, or{' '}
                      <code>expect()</code> check. Put settings inside <code>{'{ name: "..." }'}</code> with a colon{' '}
                      <code>:</code> (never <code>=</code>), use <code>const</code> for saved locators (without{' '}
                      <code>await</code>), and wrap variables in backticks like <code>{'`/path/${id}`'}</code>.
                    </p>
                    <p style={{ marginTop: '0.4rem' }}>
                      <Link to="/pages/pw-js-ts-essentials.html" style={{ color: 'var(--green)', fontWeight: 600 }}>
                        Open full JS &amp; TS Coding Rules lesson →
                      </Link>
                    </p>
                  </div>
                </div>
              )}

              <SandboxLogsPanel result={result} />
            </section>

            <section className="sandbox-preview-pane" aria-label="Live practice store target">
              <div ref={storeMountRef}>
                <PracticeStoreApp ref={storeHandleRef} runtimeRef={runtimeRef} />
              </div>
            </section>
          </div>
        </main>
      </div>
      <Footer />
    </div>
  );
}
