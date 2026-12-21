'use strict';
// Read-only gate for local release automation. Never builds, fetches, pushes or deploys.
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const VPS_BASE = 'bc5cba21614d70ab9b3e426e125d3a5d41eb8c50';
function inspectReleaseSource(root, mainRef = 'main', dependencies = {}) {
  if (!['main', 'origin/main'].includes(mainRef)) throw Error('Use main or origin/main as the reviewed application source');
  const git = dependencies.git || (args => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 15000, windowsHide: true });
    if (result.status !== 0) throw Error('Release Git check failed: ' + args[0]);
    return result.stdout.trim();
  });
  const exists = dependencies.exists || (file => fs.existsSync(path.join(root, file)));
  if (git(['branch', '--show-current']) !== 'release/vps') throw Error('Build only from the release/vps worktree; main belongs to TEST');
  if (git(['status', '--porcelain', '--untracked-files=normal'])) throw Error('Commit or review release worktree changes before building');
  git(['merge-base', '--is-ancestor', VPS_BASE, 'HEAD']);
  git(['merge-base', '--is-ancestor', mainRef, 'HEAD']);
  for (const file of ['deployment/vps/test/run-linux.cjs', 'deployment/vps/compose.production.yml', 'deployment/vps/compose.smoke.yml',
    'deployment/vps/api.Dockerfile', 'deployment/vps/web.Dockerfile', 'deployment/vps/grants.sql', 'deployment/vps/roles.sql',
    'apps/api/src/config/deployment-profile.ts', 'apps/api/src/config/runtime-policy.ts', 'apps/web/lib/request-origin.ts']) {
    if (!exists(file)) throw Error('Incomplete VPS source: ' + file);
  }
  const sourceCommit = git(['rev-parse', 'HEAD']), mainCommit = git(['rev-parse', mainRef]);
  const sourceFingerprint = (dependencies.fingerprint || require('./test/source-fingerprint.cjs'))(root);
  if (!/^[a-f0-9]{40}$/.test(sourceCommit) || !/^[a-f0-9]{40}$/.test(mainCommit) || !/^[a-f0-9]{64}$/.test(sourceFingerprint)) throw Error('Invalid source identity');
  return { readyForIsolatedBuild: true, productionApproved: false, branch: 'release/vps', worktree: root, sourceCommit, mainCommit, vpsBase: VPS_BASE, sourceFingerprint };
}
module.exports = { inspectReleaseSource };
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || args.some(arg => !['--main-ref=main', '--main-ref=origin/main'].includes(arg))) throw Error('Usage: node deployment/vps/check-release-source.cjs [--main-ref=main|origin/main]');
    console.log(JSON.stringify(inspectReleaseSource(path.resolve(__dirname, '../..'), args[0]?.split('=')[1]), null, 2));
  } catch (error) { console.error('VPS source NOT ready: ' + error.message); process.exitCode = 1; }
}
