'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict');
const { inspectReleaseSource } = require('../check-release-source.cjs');
function fixture(options = {}) {
  const calls = [];
  const dependencies = { exists: file => file !== options.missing, fingerprint: () => 'b'.repeat(64), git: args => {
    calls.push(args);
    if (args[0] === 'branch') return options.branch || 'release/vps';
    if (args[0] === 'status') return options.dirty ? ' M synthetic.txt' : '';
    if (args[0] === 'merge-base' && options.missingAncestor === args[2]) throw Error('Missing reviewed ancestor');
    return args[0] === 'rev-parse' ? 'a'.repeat(40) : '';
  } };
  return { dependencies, calls };
}
test('read-only source gate binds reviewed main and VPS ancestors to a clean release', () => {
  const { dependencies, calls } = fixture(); const result = inspectReleaseSource('/synthetic-release', 'main', dependencies);
  assert.equal(result.readyForIsolatedBuild, true); assert.equal(result.productionApproved, false);
  assert.equal(result.sourceFingerprint, 'b'.repeat(64));
  assert(calls.some(c => c[0] === 'merge-base' && c[2] === 'main'));
  assert(calls.every(c => ['branch', 'status', 'merge-base', 'rev-parse'].includes(c[0])));
  assert.equal(inspectReleaseSource('/synthetic-release', 'origin/main', dependencies).mainCommit, 'a'.repeat(40));
});
test('wrong branch, uncommitted changes, omitted main commit or missing VPS file fail closed', () => {
  for (const options of [{ branch: 'main' }, { dirty: true }, { missingAncestor: 'main' }, { missingAncestor: 'bc5cba21614d70ab9b3e426e125d3a5d41eb8c50' }, { missing: 'deployment/vps/test/run-linux.cjs' }, { missing: 'deployment/vps/compose.production.yml' }]) {
    assert.throws(() => inspectReleaseSource('/synthetic-release', 'main', fixture(options).dependencies));
  }
  assert.throws(() => inspectReleaseSource('/synthetic-release', '--unsafe', fixture().dependencies));
});
