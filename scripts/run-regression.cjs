const { buildSync } = require('esbuild');
const { mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const tmp = mkdtempSync(join(__dirname, '.regression-'));
try {
  const outfile = join(tmp, 'suite.cjs');
  buildSync({
    entryPoints: ['scripts/regression-tests.ts'], outfile,
    bundle: true, platform: 'node', format: 'cjs', packages: 'external',
    define: { 'import.meta.env': JSON.stringify({ VITE_ADMIN_EMAIL: 'admin@example.invalid' }) },
  });
  const result = spawnSync(process.execPath, ['--permission', '--allow-fs-read=*', outfile], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
