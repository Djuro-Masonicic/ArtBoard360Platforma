'use strict';
// Private credentials are forbidden; localhost synthetic API only during the build.
const http = require('node:http'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../../..');
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const body = url.pathname.includes('stats') ? { artists: 0, artworks: 0, disciplines: 0, totalArtists: 0, totalArtworks: 0, totalDisciplines: 0 }
    : { data: [], items: [], total: 0, page: 1, pageSize: 12, totalPages: 0, artists: [], testimonials: [], faqs: [] };
  response.writeHead(200, { 'content-type': 'application/json' }); response.end(JSON.stringify(body));
});
server.listen(0, '127.0.0.1', () => {
  const address = 'http://127.0.0.1:' + server.address().port;
  const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'build', 'apps/web', '--webpack'], {
    cwd: root, env: { ...process.env, ARTBOARD_BUILD_PROFILE: 'vps', INTERNAL_API_BASE_URL: address, API_BASE_URL: address, NEXT_TELEMETRY_DISABLED: '1' }, stdio: 'inherit',
  });
  child.once('error', () => { server.close(); process.exitCode = 1; });
  child.once('exit', code => {
    if (code === 0) {
      // Avoid carrying the TypeScript compiler just to load next.config.ts at runtime.
      const fs = require('node:fs'), ts = require('typescript');
      fs.writeFileSync(path.join(root, 'deployment/vps/runtime-next.config.cjs'), ts.transpileModule(fs.readFileSync(path.join(root, 'apps/web/next.config.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText);
    }
    server.close(); process.exitCode = code === 0 ? 0 : 1;
  });
});
