const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

export function readObservabilityConfig(source: NodeJS.ProcessEnv = process.env) {
  const flag = (key: string) => {
    const value = source[key];
    if (value !== undefined && value !== 'true' && value !== 'false') throw Error(`${key} must be true or false`);
    return value === 'true';
  };
  const enabled = flag('OBSERVABILITY_ENABLED');
  const database = flag('OBSERVABILITY_DB_ENABLED');
  const admin = flag('OBSERVABILITY_ADMIN_ENABLED');
  const audit = flag('OBSERVABILITY_AUDIT_ENABLED');
  const retention = flag('OBSERVABILITY_RETENTION_ENABLED');
  const ids = source.OBSERVABILITY_READER_ADMIN_IDS;
  const readers = new Set(ids === undefined || ids === '' ? [] : ids.split(',').map(id => id.toLowerCase()));
  if ([...readers].some(id => !isUuid(id))) throw Error('OBSERVABILITY_READER_ADMIN_IDS requires exact comma-separated UUIDs');
  if ((database && !enabled) || (admin && (!database || !audit)) || (retention && !database)) throw Error('Observability admin requires capture, database and independent audit; retention requires database');
  const release = source.APP_RELEASE_SHA;
  if (release !== undefined && !/^[a-f0-9]{40}$/.test(release)) throw Error('APP_RELEASE_SHA requires a full lowercase Git SHA');
  return Object.freeze({ enabled, database, admin, audit, retention, readers, release: release ?? 'unknown' });
}
