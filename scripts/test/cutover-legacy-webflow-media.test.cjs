'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { workStem, replaceUrls, makePlan, updateQuery } = require('../cutover-legacy-webflow-media.cjs');
const { destinationKey, objectUrl } = require('../copy-legacy-webflow-artworks.cjs');

test('readable artwork paths keep artist, order and stable identity', () => {
  const stem = workStem({ id: '12345678-1234-1234-1234-123456789012', title: 'More i svjetlost', orderIndex: 2 }, 'đuro-masoničić');
  assert.match(stem, /^artists\/djuro-masonicic\/artwork\/003-more-i-svjetlost-12345678-/);
  assert.match(workStem({ id: '12345678-a', title: '68d0081804efd02eeb35984b compressed 1', orderIndex: 0 }, 'umjetnik'), /001-rad-/);
});

test('keys cannot escape their storage prefix and public URLs encode original names', () => {
  assert.throws(() => destinationKey({ destinationKey: 'artists/../private/file.jpg' }, 'abc', 'jpg'), /INVALID_DESTINATION/);
  assert.throws(() => destinationKey({ destinationKey: 'payments/file.jpg' }, 'abc', 'jpg'), /INVALID_DESTINATION/);
  assert.equal(objectUrl('https://media.invalid', 'legacy-webflow/site/Slika 1, nova.jpg'), 'https://media.invalid/legacy-webflow/site/Slika%201%2C%20nova.jpg');
});

test('baseline replacement changes exact asset strings without modifying original objects', () => {
  const original = { artist: { profileImageUrl: 'old' }, works: ['old', 'text mentioning old'] };
  const changed = replaceUrls(original, new Map([['old', { publicUrl: 'new' }]]));
  assert.deepEqual(changed, { artist: { profileImageUrl: 'new' }, works: ['new', 'text mentioning old'] });
  assert.equal(original.artist.profileImageUrl, 'old');
});

test('plan refuses unverified files and includes storage companions only on permitted mutable tables', () => {
  const source = { fingerprint: 'target', tables: { Artwork: [{ id: 'a', imageUrl: 'old', storagePath: null }] } };
  assert.throws(() => makePlan(source, { assets: [{ status: 'pending' }] }), /VERIFIED/);
  const plan = makePlan(source, { assets: [{ sourceUrl: 'old', status: 'verified', r2Verified: true, publicUrl: 'new', key: 'artists/new.jpg' }] });
  assert.deepEqual(plan.updates[0], { table: 'Artwork', id: 'a', before: { imageUrl: 'old', storagePath: null }, after: { imageUrl: 'new', storagePath: 'artists/new.jpg' } });
});

test('SQL uses ID plus original values, parameters, and a reversible patch', () => {
  const rows = [{ id: 'a', before: { imageUrl: 'old', storagePath: null }, after: { imageUrl: 'new', storagePath: 'artists/new.jpg' } }];
  const forward = updateQuery('Artwork', rows), reverse = updateQuery('Artwork', rows, true);
  assert.match(forward.text, /t\.id=p\.id/); assert.match(forward.text, /IS NOT DISTINCT FROM/);
  assert.equal(JSON.parse(forward.values[0])[0].before.imageUrl, 'old');
  assert.equal(JSON.parse(reverse.values[0])[0].before.imageUrl, 'new');
  assert.equal(JSON.parse(reverse.values[0])[0].after.imageUrl, 'old');
  assert.doesNotMatch(forward.text, /updatedAt|revision|DELETE|DROP/);
});

test('purchase snapshots, billing data and arbitrary columns cannot be updated', () => {
  assert.throws(() => updateQuery('PortfolioPurchase', []), /TABLE_NOT_ALLOWED/);
  assert.throws(() => updateQuery('ArtistSubscription', []), /TABLE_NOT_ALLOWED/);
  assert.throws(() => updateQuery('Artwork', [{ after: { title: 'changed' } }]), /COLUMN_NOT_ALLOWED/);
});
