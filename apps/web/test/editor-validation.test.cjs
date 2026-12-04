const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'Node', jsx: 'react-jsx' } });
const { portfolioCheckoutIssues, promotionCheckoutIssues, qrCheckoutIssues } = require('../lib/editor-validation.ts');
const { generationIssues } = require('@artboard/promotion-renderer');

test('Portfolio identifies each missing field and the profile panel', () => {
  const issues = portfolioCheckoutIssues({ artistName: '', email: '' }, true);
  assert.deepEqual(issues.map(i => [i.step, i.field]), [['profile', 'Ime i prezime'], ['profile', 'E-mail'], ['profile', 'Datum rođenja']]);
  assert.match(issues[0].message, /ime i prezime/);
  assert.match(issues[1].message, /e-mail/);
  assert.match(portfolioCheckoutIssues({ artistName: 'Test', email: 'bad' })[0].message, /nije ispravna/);
});
test('Valid Portfolio does not require optional biography, links, collection or birth date', () => {
  assert.deepEqual(portfolioCheckoutIssues({ artistName: 'Test', email: 'test@example.invalid' }), []);
  assert.deepEqual(portfolioCheckoutIssues({ artistName: 'Test' }, false, false), []);
  assert.equal(portfolioCheckoutIssues({ artistName: 'Test', email: ' test@example.invalid ' })[0].field, 'E-mail');
});
test('Optional Behance matches the existing API profile URL rules', () => {
  assert.deepEqual(portfolioCheckoutIssues({ artistName: 'Test', email: 'test@example.invalid', behanceUrl: 'behance.net/test' }), []);
  assert.equal(portfolioCheckoutIssues({ artistName: 'Test', email: 'test@example.invalid', behanceUrl: 'https://behance.net.evil.invalid/test' })[0].field, 'Behance');
});
test('Promotion selection rules navigate to content; title rules navigate to templates', () => {
  const config = { template: 6, version: 0, artworkIds: [], publicationTitle: 'Lorem ipsum' };
  const issues = promotionCheckoutIssues('Test', generationIssues(config));
  assert.deepEqual(issues.map(i => [i.step, i.field]), [['1', 'Radovi'], ['0', 'Naslov objave']]);
  assert.match(issues[0].message, /najmanje 2/);
  assert.deepEqual(promotionCheckoutIssues('', [])[0], { step: '2', field: 'Ime na objavi', message: 'Unesi ime na objavi.' });
});
test('Gallery needs three works, Panorama one; valid Slider title and two works pass', () => {
  assert.match(promotionCheckoutIssues('Test', generationIssues({ template: 3, artworkIds: ['a', 'b'] }))[0].message, /najmanje 3/);
  assert.deepEqual(promotionCheckoutIssues('Test', generationIssues({ template: 9, version: 0, artworkIds: ['a'] })), []);
  assert.deepEqual(promotionCheckoutIssues('Test', generationIssues({ template: 6, version: 0, artworkIds: ['a', 'b'], publicationTitle: 'Test kolekcija' })), []);
  assert.equal(promotionCheckoutIssues('Test', generationIssues({ template: 8, artworkIds: ['a'] }))[0].field, 'Naziv kolekcije');
});
test('QR validates selected contacts individually without requiring unselected contacts', () => {
  const config = { name: 'Test', selectedContacts: ['email'], contacts: { email: '', phone: '' } };
  assert.deepEqual(qrCheckoutIssues(config, true).map(i => i.field), ['Email']);
  config.contacts.email = 'bad'; assert.match(qrCheckoutIssues(config, true)[0].message, /Ispravi e-mail/);
  config.contacts.email = 'test@example.invalid'; assert.deepEqual(qrCheckoutIssues(config, true), []);
});
test('QR reports missing name, contact selection and unavailable public destination', () => {
  assert.deepEqual(qrCheckoutIssues({ name: '', contacts: {}, selectedContacts: [] }, false).map(i => [i.step, i.field]), [
    ['0', 'Ime i prezime na kartici'], ['0', 'Kontakt na poleđini'], ['0', 'QR destinacija'],
  ]);
});
