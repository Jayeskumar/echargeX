import type { LogEntry } from '@/services/logger';

const SECRET_KEYS = /("?(?:accessToken|refreshToken|password|secret|token|authorization|apiKey)"?\s*[:=]\s*)("[^"]*"|[^\s,}]+)/gi;
const MAX_DATA_CHARS = 400;

/** Redact secrets from free text (tokens, passwords) before it is shown or copied. */
export function redact(text: string): string {
  return text.replace(SECRET_KEYS, '$1"[redacted]"').replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/g, 'Bearer [redacted]');
}

function stringifyData(data: unknown): string {
  if (data === undefined || data === null || data === '') return '';
  if (data instanceof Error) return `${data.name}: ${data.message}`;
  if (typeof data === 'string') return data;
  try {
    const seen = new WeakSet<object>();
    return JSON.stringify(data, (_k, v: unknown) => {
      if (v instanceof Error) return { name: v.name, message: v.message };
      if (typeof v === 'object' && v !== null) {
        if (seen.has(v)) return '[circular]';
        seen.add(v);
      }
      return v;
    });
  } catch {
    return String(data);
  }
}

/** One log line: "12:04:05.123 WARN [scope] message {data}" — redacted and truncated. */
export function formatLogEntry(entry: LogEntry): string {
  const time = entry.ts.length >= 23 ? entry.ts.slice(11, 23) : entry.ts;
  let data = stringifyData(entry.data);
  if (data.length > MAX_DATA_CHARS) data = `${data.slice(0, MAX_DATA_CHARS)}…`;
  return redact(`${time} ${entry.level.toUpperCase().padEnd(5)} [${entry.scope}] ${entry.message}${data ? ` ${data}` : ''}`);
}

/** Plain-text support report (environment block + newest-first logs). */
export function buildDiagnosticsReport(info: { label: string; value: string }[], entries: readonly LogEntry[]): string {
  const env = info.map((i) => `${i.label}: ${i.value}`).join('\n');
  const logs = [...entries].reverse().map(formatLogEntry).join('\n');
  return `eChargeX diagnostics — ${new Date().toISOString()}\n\n${env}\n\n--- Recent logs (${entries.length}) ---\n${logs}`;
}
