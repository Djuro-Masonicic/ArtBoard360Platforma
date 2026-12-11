// Local desktop pgAdmin; no credentials are committed or printed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const dotenv = require('dotenv');

const root = path.resolve(__dirname, '..');
const folder = path.join(root, '.data', 'pgadmin');
const url = 'http://127.0.0.1:5050';
function run(args, options = {}) {
  const result = spawnSync('docker', args, { cwd: root, encoding: 'utf8', windowsHide: true, ...options });
  if (result.error || result.status !== 0) throw Error('DOCKER_COMMAND_FAILED');
  return result.stdout?.trim();
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
  const flag = process.argv.indexOf('--env-file');
  const privateFile = flag >= 0 ? process.argv[flag + 1] : path.join(process.env.USERPROFILE || process.env.HOME || '', '.artboard-secrets', 'allsecure.env');
  if (!privateFile || !fs.existsSync(privateFile)) throw Error('PRIVATE_ENV_FILE_REQUIRED');
  const base = path.join(root, '.env');
  const config = { ...(fs.existsSync(base) ? dotenv.parse(fs.readFileSync(base)) : {}), ...dotenv.parse(fs.readFileSync(privateFile)) };
  if (!['staging', 'test', 'development'].includes(config.APP_ENV) || config.ALLSECURE_SANDBOX_ENABLED !== 'true') throw Error('TEST_CONFIGURATION_REQUIRED');
  // Match Prisma Studio's precedence; neither URL is passed on the command line.
  const database = new URL(config.DIRECT_URL || config.DATABASE_URL || 'postgresql://invalid');
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || !/(?:railway|rlwy)/i.test(database.hostname) || database.hostname.endsWith('.railway.internal')) throw Error('SHARED_PUBLIC_TEST_DATABASE_REQUIRED');
  const db = decodeURIComponent(database.pathname.slice(1));
  const user = decodeURIComponent(database.username), password = decodeURIComponent(database.password);
  if (!db || !user || !password || [db, user, password].some(value => /[\r\n\0]/.test(value))) throw Error('INVALID_DATABASE_CONFIGURATION');
  const host = database.hostname, port = Number(database.port || 5432);
  const ssl = database.searchParams.get('sslmode') || 'prefer';
  if (!['disable', 'allow', 'prefer', 'require', 'verify-ca', 'verify-full'].includes(ssl)) throw Error('UNSUPPORTED_SSL_MODE');

  fs.mkdirSync(folder, { recursive: true });
  const write = (name, content) => fs.writeFileSync(path.join(folder, name), content, { mode: 0o600 });
  const pgEscape = value => String(value).replace(/\\/g, '\\\\').replace(/:/g, '\\:');
  write('pgpass', [host, port, db, user, password].map(pgEscape).join(':') + '\n');
  const adminPassword = path.join(folder, 'admin-password');
  if (!fs.existsSync(adminPassword)) write('admin-password', crypto.randomBytes(32).toString('base64url'));
  write('servers.json', JSON.stringify({ Servers: { 1: {
    Name: 'ArtBoard - zajednicka TEST baza (Railway)', Group: 'ArtBoard',
    Host: host, Port: port, MaintenanceDB: db, Username: user, SSLMode: ssl, DBRestriction: db,
    ConnectionParameters: { sslmode: ssl, connect_timeout: 10, passfile: '/var/lib/pgadmin/.pgpass' },
    Comment: 'Ista testna baza kao localhost i javni Railway API.', BGColor: '#e9f1ff', FGColor: '#17233d',
  } } }, null, 2));
  const file = name => path.join(folder, name).replaceAll('\\', '/');
  const compose = { services: { pgadmin: {
    image: 'dpage/pgadmin4:9.19', container_name: 'artboard-pgadmin',
    restart: 'unless-stopped', ports: ['127.0.0.1:5050:80'],
    environment: {
      PGADMIN_DEFAULT_EMAIL: 'admin@artboard360.me', PGADMIN_DEFAULT_PASSWORD_FILE: '/run/secrets/admin-password',
      PGADMIN_DISABLE_POSTFIX: '1', PGADMIN_CONFIG_SERVER_MODE: 'False',
      PGADMIN_CONFIG_DESKTOP_USER: "'admin@artboard360.me'", PGADMIN_CONFIG_MASTER_PASSWORD_REQUIRED: 'False',
      PGADMIN_REPLACE_SERVERS_ON_STARTUP: 'True', PGPASS_FILE: '/run/secrets/pgpass',
    },
    volumes: [
      'pgadmin-data:/var/lib/pgadmin',
      { type: 'bind', source: file('servers.json'), target: '/pgadmin4/servers.json', read_only: true },
      { type: 'bind', source: file('admin-password'), target: '/run/secrets/admin-password', read_only: true },
      { type: 'bind', source: file('pgpass'), target: '/run/secrets/pgpass', read_only: true },
    ],
  } }, volumes: { 'pgadmin-data': {} } };
  write('compose.json', JSON.stringify(compose, null, 2));

  try { run(['info', '--format', '{{.ServerVersion}}'], { timeout: 10000 }); }
  catch {
    const desktop = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Docker', 'Docker', 'Docker Desktop.exe');
    if (process.platform !== 'win32' || !fs.existsSync(desktop)) throw Error('START_DOCKER_FIRST');
    spawn('powershell.exe', ['-NoProfile', '-Command', 'Start-Process -FilePath $env:ARTBOARD_DOCKER_DESKTOP -WindowStyle Hidden'], {
      env: { ...process.env, ARTBOARD_DOCKER_DESKTOP: desktop }, windowsHide: true, stdio: 'ignore',
    }).unref();
    let ready = false;
    for (let i = 0; i < 60; i++) {
      await sleep(1000);
      try { run(['info', '--format', '{{.ServerVersion}}'], { timeout: 3000 }); ready = true; break; } catch { /* startup */ }
    }
    if (!ready) throw Error('DOCKER_STARTUP_TIMEOUT');
  }
  console.info('Starting local pgAdmin for the shared TEST database. Private configuration stays in ignored .data/pgadmin.');
  run(['compose', '-p', 'artboard-db-admin', '-f', file('compose.json'), 'up', '-d'], { stdio: 'inherit' });
  let ready = false;
  for (let i = 0; i < 90; i++) {
    try { const response = await fetch(url + '/misc/ping', { signal: AbortSignal.timeout(2000) }); if (response.ok) { ready = true; break; } } catch { /* startup */ }
    await sleep(1000);
  }
  if (!ready) throw Error('PGADMIN_STARTUP_TIMEOUT');
  console.info('pgAdmin ready: ' + url);
  if (!process.argv.includes('--no-open') && process.platform === 'win32') {
    spawnSync('powershell.exe', ['-NoProfile', '-Command', "Start-Process 'http://127.0.0.1:5050'"], { windowsHide: true, stdio: 'ignore' });
  }
}
main().catch(error => { console.error(/^[A-Z_]+$/.test(error.message || '') ? error.message : 'PGADMIN_START_FAILED'); process.exitCode = 1; });
