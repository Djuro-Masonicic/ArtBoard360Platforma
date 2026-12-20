'use strict';
function migrationUrl(source) {
  const { readDeploymentProfile } = require('../../apps/api/dist/src/config/deployment-profile.js');
  if (readDeploymentProfile(source) !== 'vps' || source.APP_ENV !== 'production' || source.NODE_ENV !== 'production') throw Error('Explicit VPS migrator configuration required');
  if (source.VPS_RESOURCE_ACKNOWLEDGEMENT !== 'dedicated-production-resources') throw Error('VPS resource acknowledgement required');
  const value = source.DIRECT_URL;
  if (!value) throw Error('Explicit DIRECT_URL required; no root dotenv fallback');
  // Reuse the same target validation/CA file validation, without importing AppModule or env.ts.
  require('../../apps/api/dist/src/config/database-connection.js').migrationDatabaseConfig(value, source);
  const url = new URL(value);
  url.searchParams.set('sslmode', 'require');
  url.searchParams.set('sslaccept', 'strict');
  url.searchParams.set('sslcert', source.PG_TLS_CA_FILE);
  url.searchParams.set('connect_timeout', '5');
  return url.href;
}
module.exports = { migrationUrl };
