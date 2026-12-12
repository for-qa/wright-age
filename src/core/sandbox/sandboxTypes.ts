export type SandboxLogStatus = 'info' | 'pass' | 'fail' | 'warn';

export interface SandboxLogEntry {
  readonly id: string;
  readonly step: string;
  readonly status: SandboxLogStatus;
  readonly message: string;
  readonly durationMs?: number;
}

export interface SandboxScenario {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly description: string;
  readonly starterCode: string;
  readonly solutionCode: string;
  readonly hint: string;
  readonly topicFile: string;
}

export interface SandboxRunResult {
  readonly passed: boolean;
  readonly logs: readonly SandboxLogEntry[];
  readonly durationMs: number;
}

export interface SandboxFetchRequest {
  readonly url: string;
  readonly method: string;
  readonly body?: string;
}

export interface SandboxFetchResponse {
  readonly status: number;
  readonly body: string;
}

export type SandboxRouteHandler = (route: {
  request: () => { url: () => string; method: () => string; postData: () => string | null; postDataJSON: () => unknown };
  fulfill: (opts: { status?: number; contentType?: string; body?: string; json?: unknown }) => Promise<void>;
  continue: () => Promise<void>;
  abort: (reason?: string) => Promise<void>;
}) => Promise<void> | void;

export interface SandboxDialogEvent {
  readonly type: 'confirm' | 'alert';
  readonly message: string;
  accept: () => Promise<void>;
  dismiss: () => Promise<void>;
}

export type SandboxDialogHandler = (dialog: SandboxDialogEvent) => Promise<void> | void;
