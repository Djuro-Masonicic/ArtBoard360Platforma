// Local shared-test runner. Private env stays on this computer, outside git.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dotenv = require('dotenv');
const { readBillingReport, formatBillingSummary } = require('./billing-job-report.cjs');

const root = path.resolve(__dirname, '..');
function main() {
  const position = process.argv.indexOf('--env-file');
  const privateFile = position >= 0 ? process.argv[position + 1] : path.join(process.env.USERPROFILE || process.env.HOME || '', '.artboard-secrets', 'allsecure.env');
  if (!privateFile || !fs.existsSync(privateFile)) throw Error('PRIVATE_ENV_FILE_REQUIRED');
  const base = path.join(root, '.env');
  const config = { ...(fs.existsSync(base) ? dotenv.parse(fs.readFileSync(base)) : {}), ...dotenv.parse(fs.readFileSync(privateFile)) };
  if (config.APP_ENV !== 'staging' || config.ALLSECURE_SANDBOX_ENABLED !== 'true' || config.ALLSECURE_API_ORIGIN !== 'https://asxgw.paymentsandbox.cloud') throw Error('SHARED_SANDBOX_CONFIGURATION_REQUIRED');
  const database = new URL(config.DATABASE_URL || 'postgresql://invalid');
  if (!/(?:railway|rlwy)/i.test(database.hostname) || database.hostname.endsWith('.railway.internal')) throw Error('SHARED_PUBLIC_TEST_DATABASE_REQUIRED');
  const executable = path.join(root, 'apps/api/dist/scripts/billing-renewals.js');
  if (!fs.existsSync(executable)) throw Error('BUILD_API_BEFORE_RUNNING_JOB');
  const checkOnly = process.argv.includes('--check');
  const folder = path.join(root, '.data/billing-test-job');
  fs.mkdirSync(folder, { recursive: true });
  const result = spawnSync(process.execPath, [executable], {
    cwd: root, encoding: 'utf8', timeout: 20 * 60 * 1000, maxBuffer: 1024 * 1024,
    env: { ...process.env, ...config, PREMIUM_RECURRING_ENABLED: 'true', BILLING_WORKER_ENABLED: 'true', BILLING_CHECK_ONLY: String(checkOnly) },
    windowsHide: true,
  });
  const summary = { finishedAt: new Date().toISOString(), checkOnly, exitCode: result.status, processError: result.error?.code, success: result.status === 0,
    result: readBillingReport(result.stdout, checkOnly) };
  // CLI output is private; only the nonsensitive result is printed to callers.
  fs.appendFileSync(path.join(folder, summary.finishedAt.slice(0, 10) + '.log'), JSON.stringify(summary) + '\n' + (result.stdout || '') + (result.stderr || '') + '\n');
  fs.writeFileSync(path.join(folder, 'last-run.json'), JSON.stringify(summary, null, 2));
  console.info(formatBillingSummary(summary));
  process.exitCode = result.status === 0 ? 0 : 1;
}
try { main(); } catch (error) {
  console.error(/^[A-Z_]+$/.test(error.message || '') ? error.message : 'BILLING_TEST_JOB_FAILED');
  process.exitCode = 1;
}
