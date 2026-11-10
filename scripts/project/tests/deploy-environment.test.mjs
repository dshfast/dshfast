import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runProduct } from '../run.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const fixtureSuites = [
  'packages/build/dshfast-build-product/tests/consumer.test.mjs',
  'scripts/template/tests/config.test.mjs',
  'scripts/conformance/tests/metadata-roster.test.mjs',
];

test('default web deployment keeps its target while release tests use isolated product fixtures', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'dsh-deploy-environment-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const configPath = join(directory, 'deployment.json');
  writeFileSync(configPath, JSON.stringify({
    workerName: 'operator-staging', authBaseUrl: 'https://operator-staging.example.org',
    authDatabaseName: 'operator-db', authDatabaseId: '11111111-1111-4111-8111-111111111111',
    filesBucket: 'operator-files',
  }));

  // Intercept the CLI's build tools and stop at release verification, before any cloud operation.
  const spawn = childProcess.spawnSync;
  const verified = new Error('release tests completed');
  const stages = [];
  const mock = t.mock.method(childProcess, 'spawnSync', (exe, args, { cwd, env }) => {
    if (exe === process.execPath) return { status: 0 };
    assert.equal(exe, 'pnpm');
    assert.equal(env.DSH_APP, 'web');
    assert.equal(env.DSH_DEPLOYMENT_CONFIG, configPath);
    if (args.join(' ') === 'exec cf build') {
      const result = spawn(process.execPath, ['--input-type=module', '-e', `
        import assert from 'node:assert/strict';
        import { createDshCloudflareConfig } from '../../packages/build/dshfast-build-product/src/cloudflare.mjs';
        const bindings = new Proxy({}, { get: () => value => value });
        const { worker } = createDshCloudflareConfig({ bindings, exports: bindings, defineConfig: value => value });
        assert.equal(worker.name, 'operator-staging');
        assert.equal(worker.env.AUTH_DB.name, 'operator-db');
        assert.equal(worker.env.FILES.name, 'operator-files');
      `], { cwd, env, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      stages.push('build');
      return { status: 0 };
    }
    assert.deepEqual(args, ['run', 'verify:release']);
    // Release verification runs these fixture suites from the repository root.
    const result = spawn(process.execPath, ['--test', ...fixtureSuites], { cwd: root, env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    stages.push('verify:release');
    throw verified;
  });
  syncBuiltinESMExports();
  t.after(() => { mock.mock.restore(); syncBuiltinESMExports(); });

  await assert.rejects(runProduct(['deploy', '--app', 'web'], {
    PATH: process.env.PATH, DSH_PRODUCT_ROOT: root, DSH_DEPLOYMENT_CONFIG: configPath,
  }), error => error === verified);
  assert.deepEqual(stages, ['build', 'verify:release']);
});
