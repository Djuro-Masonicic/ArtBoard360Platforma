// Synthetic messages only. No .env files, real transport, database or gateway.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
Object.assign(process.env, { NODE_ENV:'test', APP_ENV:'test', DATABASE_URL:'postgresql://test:test@127.0.0.1:1/unused',
  R2_ACCOUNT_ID:'unused', R2_ACCESS_KEY_ID:'unused', R2_SECRET_ACCESS_KEY:'unused', R2_BUCKET_NAME:'unused', R2_PUBLIC_URL:'https://storage.invalid',
  ADMIN_AUTH_SECRET:'synthetic-mail-frame-only', SITE_BASE_URL:'https://example.invalid',
  RESEND_API_KEY:'re_synthetic_test_key', RESEND_FROM_EMAIL:'Old Display Name <noreply@example.invalid>', EMAIL_TEST_RECIPIENT:'' });
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
require('reflect-metadata');
const { renderArtBoardMail, artBoardSender, artBoardMailIdentity } = require('../src/mail/artboard-mail-frame');
const { ResendMailService } = require('../src/mail/resend-mail.service');

test('sender display becomes ArtBoard while retaining the configured verified mailbox', () => {
  assert.equal(artBoardSender('Old Display Name <noreply@example.invalid>'), 'ArtBoard <noreply@example.invalid>');
  assert.equal(artBoardSender('noreply@example.invalid'), 'ArtBoard <noreply@example.invalid>');
  assert.throws(() => artBoardSender('Name <noreply@example.invalid>\r\nBcc: other@example.invalid'));
  assert.throws(() => artBoardSender('not a mailbox'));
});

test('cover 13 escapes dynamic fields, retains protected actions and includes PNG and CSS gradients', () => {
  const html = renderArtBoardMail({ siteBaseUrl:'https://example.invalid/app', category:'<script>category</script>',
    title:'<img onerror=alert(1)>', intro:'A & B < C', body:'<p>Existing safe content</p>',
    action:{label:'Open <order>',href:'https://example.invalid/order?x=1&y=2#access=synthetic'},footerNotice:'Notice <text>' });
  for(const expected of ['data-artboard-mail="13"','alt="ArtBoard"','https://example.invalid/email/artboard-logo.png',
    'https://example.invalid/email/artboard-gradient.png','background-image:linear-gradient','<!--[if mso]>',
    '&lt;script&gt;category&lt;/script&gt;','&lt;img onerror=alert(1)&gt;','A &amp; B &lt; C',
    '?x=1&amp;y=2#access=synthetic','<p>Existing safe content</p>']) assert(html.includes(expected), expected);
  assert(!html.includes('<script>'));assert(!html.includes('src="/'));assert(!html.includes('data:image'));
});

test('the raster fallback contains a continuous gradient rather than five flat color segments', async () => {
  const sharp = require('sharp');
  const { data, info } = await sharp(path.join(__dirname,'../../web/public/email/artboard-gradient.png')).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,1200);assert.equal(info.height,16);
  const colors = new Set();
  for(let x=0;x<info.width;x++){const i=(8*info.width+x)*info.channels;colors.add(`${data[i]},${data[i+1]},${data[i+2]}`);}
  assert(colors.size>400, `Expected smooth color changes, received ${colors.size} colors`);
});

test('other ArtBoard message types use the same cover once without changing recipient or idempotency', async () => {
  const service = new ResendMailService(), messages=[];
  service.client = { emails:{ send:async(body,options)=>{messages.push({body,options});return {data:{id:'synthetic-message'}};} } };
  for(const mailType of ['contact message','artist submission notification','opportunity review notification','artist deletion acknowledgement']) {
    await service.sendWithLogging({mailType,recipients:['buyer@example.invalid'],subject:'Synthetic notice',text:'Original message',
      html:'<p>Original safe content</p>',idempotencyKey:`synthetic/${mailType}`,sensitive:true});
  }
  for(const {body,options} of messages){
    assert.deepEqual(body.to,['buyer@example.invalid']);assert.equal(body.from,'ArtBoard <noreply@example.invalid>');
    assert(body.subject.startsWith('ArtBoard'));assert(body.text.includes('Original message'));
    assert.equal((body.html.match(/data-artboard-mail="13"/g)||[]).length,1);assert(body.html.includes('<p>Original safe content</p>'));
    assert(options.idempotencyKey.startsWith('synthetic/'));
  }
  assert.equal(artBoardMailIdentity('artist password reset').title,'NOVA LOZINKA.');
});

test('password reset keeps the original recipient, private token and expiration instructions inside the new design', async () => {
  const service = new ResendMailService();let message;
  service.client={emails:{send:async body=>{message=body;return {data:{id:'synthetic-message'}};}}};
  await service.sendArtistPasswordResetEmail({artistName:'<b>Ana</b>',email:'buyer@example.invalid',
    resetUrl:'https://example.invalid/reset?token=synthetic-private-token',expiresAt:new Date('2026-12-11T20:00:00Z')});
  assert.deepEqual(message.to,['buyer@example.invalid']);assert(message.html.includes('&lt;b&gt;Ana&lt;/b&gt;'));
  assert(message.html.includes('token=synthetic-private-token'));assert(message.html.includes('60 minuta'));
  assert.equal((message.html.match(/data-artboard-mail="13"/g)||[]).length,1);
});
