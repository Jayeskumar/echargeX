/* Structured logger with an in-memory ring buffer (shown in Settings → Diagnostics) and a pluggable
 * sink for crash/error reporting (e.g. Sentry) — wire a real sink in production via setLogSink(). */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  ts: string;
  level: LogLevel;
  scope: string;
  message: string;
  data?: unknown;
}

type Sink = (entry: LogEntry) => void;

const MAX_ENTRIES = 200;
const buffer: LogEntry[] = [];
let sink: Sink | null = null;

function write(level: LogLevel, scope: string, message: string, data?: unknown): void {
  const entry: LogEntry = { ts: new Date().toISOString(), level, scope, message, data };
  buffer.push(entry);
  if (buffer.length > MAX_ENTRIES) buffer.shift();
  if (__DEV__) {
    const line = `[${scope}] ${message}`;
    // eslint-disable-next-line no-console
    (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(line, data ?? '');
  }
  try {
    sink?.(entry);
  } catch {
    /* never let telemetry break the app */
  }
}

export const logger = {
  debug: (scope: string, message: string, data?: unknown) => write('debug', scope, message, data),
  info: (scope: string, message: string, data?: unknown) => write('info', scope, message, data),
  warn: (scope: string, message: string, data?: unknown) => write('warn', scope, message, data),
  error: (scope: string, message: string, data?: unknown) => write('error', scope, message, data),
  entries: (): readonly LogEntry[] => buffer.slice(),
  clear: () => {
    buffer.length = 0;
  },
};

export function setLogSink(next: Sink | null): void {
  sink = next;
}
