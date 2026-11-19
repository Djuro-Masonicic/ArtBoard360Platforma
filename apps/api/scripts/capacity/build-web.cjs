const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../../..'), dir = path.join(root, '.tmp/capacity-web');
fs.mkdirSync(dir, { recursive: true });
fs.cpSync(path.join(root, 'apps/web/app'), path.join(dir, 'app'), { recursive: true });
fs.appendFileSync(path.join(dir, 'app/globals.css'), '\n@source "../../../apps/web";\n');
fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ private: true }));
fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ extends: '../../apps/web/tsconfig.json', compilerOptions: { baseUrl: '../../apps/web', paths: { '@/*': ['./*'] }, incremental: false }, include: ['app/**/*.ts','app/**/*.tsx','.next/types/**/*.ts'], exclude: ['node_modules'] }));
fs.writeFileSync(path.join(dir, 'next.config.js'), `const path=require('path');module.exports={reactStrictMode:true,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=path.resolve(__dirname,'../../apps/web');return c}}`);
fs.copyFileSync(path.join(root, 'apps/web/postcss.config.mjs'), path.join(dir, 'postcss.config.mjs'));
// Builds cannot use credentials from local .env files or reach production.
const env = { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:4197', INTERNAL_API_BASE_URL: 'http://127.0.0.1:4197', API_BASE_URL: 'http://127.0.0.1:4197' };
execFileSync(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'),'build','--webpack'], { cwd: dir, env, stdio: 'inherit' });
console.log('Capacity production web build:', dir);
