// Substitute only the S3 transport. Keep production upload/read/path/size validation.
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
exports.install = (Storage, images) => {
  if (process.env.ARTBOARD_CAPACITY_LINUX !== '1' || !fs.existsSync('/.dockerenv')) throw Error('Test container required');
  const root = path.join(process.env.ARTBOARD_CAPACITY_DIR, 'objects');
  const source = key => { const match = /^capacity\/(\d+)\.jpg$/.exec(key); if (!match || !images[Number(match[1])]) throw Error('Unknown synthetic source'); return Buffer.from(images[Number(match[1])].split(',')[1], 'base64'); };
  Storage.prototype.createClient = () => ({ send: async command => {
    const { Bucket, Key, Body } = command.input;
    if (!['capacity-public', 'capacity-private'].includes(Bucket) || typeof Key !== 'string' || Key.includes('..') || !/^[a-zA-Z0-9_./-]+$/.test(Key)) throw Error('Only isolated capacity objects allowed');
    if (command.constructor.name === 'GetObjectCommand') {
      const b = Bucket === 'capacity-public' ? source(Key) : fs.readFileSync(path.join(root, Bucket, Key));
      return { Body: Readable.from([b]), ContentLength: b.length };
    }
    if (command.constructor.name !== 'PutObjectCommand' || Bucket !== 'capacity-private') throw Error('Deletion and public storage writes are disabled');
    const dest = path.join(root, Bucket, Key); fs.mkdirSync(path.dirname(dest), { recursive: true }); await fs.promises.writeFile(dest, Body);
    return { ETag: 'capacity-local' };
  } });
  const nativeFetch = global.fetch;
  global.fetch = (value, options) => {
    const url = new URL(typeof value === 'string' ? value : value.url || value.href);
    if (url.origin === 'https://storage.invalid') return Promise.resolve(new Response(source(url.pathname.slice(1)), { headers: { 'content-type': 'image/jpeg' } }));
    if (url.hostname !== '127.0.0.1' || !['4197', '3197'].includes(url.port)) throw Error('External fetch disabled in capacity test');
    return nativeFetch(value, options);
  };
};
