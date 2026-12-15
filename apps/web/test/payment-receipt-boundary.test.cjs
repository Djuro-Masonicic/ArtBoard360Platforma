const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ts = require('typescript');

test('web receipt imports type-check without Prisma or API runtime modules', () => {
  const web = path.resolve(__dirname, '..');
  const config = ts.readConfigFile(path.join(web, 'tsconfig.json'), ts.sys.readFile);
  assert.equal(config.error, undefined);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, web);
  const options = { ...parsed.options, noEmit: true, incremental: false };
  const host = ts.createCompilerHost(options);
  // Model Vercel's frontend-only install, even when Prisma exists locally.
  host.resolveModuleNames = (names, containingFile) => names.map(name =>
    name === '@prisma/client' ? undefined : ts.resolveModuleName(name, containingFile, options, host).resolvedModule);
  const program = ts.createProgram([
    path.join(web, 'lib/payment-context.ts'),
    path.join(web, 'components/payment-receipt-details.tsx'),
    require.resolve('next/types/global.d.ts'),
  ], options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => web, getCanonicalFileName: file => file, getNewLine: () => '\n',
  }));
  const apiFiles = program.getSourceFiles().map(source => source.fileName.replaceAll('\\', '/'))
    .filter(file => file.includes('/apps/api/'));
  assert.equal(apiFiles.length, 3);
  assert(apiFiles.every(file => /\/(?:payment-receipt(?:\.types|-summary)|payment-result-description)\.ts$/.test(file)), apiFiles.join('\n'));
});
