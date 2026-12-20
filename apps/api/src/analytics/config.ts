import { isUuid } from '../observability/config';
export function readAnalyticsConfig(source: NodeJS.ProcessEnv = process.env) {
  const flag = (name: string) => {
    if (source[name] !== undefined && !['true','false'].includes(source[name]!)) throw Error('Invalid analytics flag: '+name);
    return source[name] === 'true';
  };
  const users=flag('ANALYTICS_USERS_ENABLED'), visitors=flag('ANALYTICS_VISITORS_ENABLED'), features=flag('ANALYTICS_FEATURES_ENABLED');
  const admin=flag('ANALYTICS_ADMIN_ENABLED'), retention=flag('ANALYTICS_RETENTION_ENABLED');
  const rawReaders=source.ANALYTICS_READER_ADMIN_IDS || '';
  const readers=new Set(rawReaders ? rawReaders.split(',').map(id=>id.toLowerCase()) : []);
  if ([...readers].some(id=>!isUuid(id))) throw Error('Analytics readers must be exact UUIDs');
  const secret=source.ANALYTICS_INGEST_SECRET || '';
  if (visitors && (secret.length<32 || secret.length>256 || /\s/.test(secret))) throw Error('Dedicated analytics ingest secret required');
  if (admin && source.OBSERVABILITY_AUDIT_ENABLED !== 'true') throw Error('Analytics reads require independent audit');
  if (retention && !users && !visitors && !features) throw Error('Analytics retention requires capture');
  return Object.freeze({users,visitors,features,admin,retention,readers,secret});
}
export const analyticsConfig=readAnalyticsConfig();
