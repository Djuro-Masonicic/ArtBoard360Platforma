import { apiFetch, buildQueryString } from './api';
export type ApplicationLog = {
  id: string; occurredAt: string; module: string; service: string; level: 'WARN' | 'ERROR';
  eventName: string; message: string; errorCode: string; requestId: string | null;
  correlationId: string | null; actorType: string; actorId: string | null; entityId: string | null;
  durationMs: number | null; attempt: number | null; release: string; fingerprint: string;
  metadata?: Record<string, string | number>;
};
export type ApplicationLogList = {
  items: ApplicationLog[]; from: string; to: string; nextCursor: string | null;
  capture: { enabled: boolean; databaseEnabled: boolean; queued: number; dropped: number; failures: number; written: number; lastFlushAt: string | null; cooldown: boolean; stdoutDropped: number; retentionEnabled: boolean; retentionFailed: boolean };
};
export function applicationLogs(token: string, query: Record<string, string | undefined>) {
  return apiFetch<ApplicationLogList>('/admin/application-logs' + buildQueryString(query), { headers: { Authorization: `Bearer ${token}` } });
}
export function applicationLog(token: string, id: string) {
  return apiFetch<ApplicationLog>(`/admin/application-logs/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
}
