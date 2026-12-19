'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const map = require('../../apps/api/src/config/legacy-media-map.json');
// Run after the API build so this exercises the same helper used by PDF/QR rendering.
const { resolveLegacyMediaUrl } = require('../../apps/api/dist/src/config/legacy-media.js');

test('all inventoried legacy originals resolve without changing the stored source mapping', () => {
  const before = JSON.stringify(map);
  assert.ok(Object.keys(map).length > 0);
  for (const [source, destination] of Object.entries(map)) {
    assert.equal(resolveLegacyMediaUrl(source), destination);
    assert.equal(resolveLegacyMediaUrl(source + '#preview'), destination);
    assert.equal(new URL(destination).protocol, 'https:');
  }
  assert.equal(JSON.stringify(map), before);
});

test('R2, Base64 and unknown URLs keep their original meaning', () => {
  for (const input of ['data:image/jpeg;base64,abc', 'https://example.invalid/unknown.jpg', 'toString', '__proto__', ...Object.values(map).slice(0, 5)]) assert.equal(resolveLegacyMediaUrl(input), input);
});
