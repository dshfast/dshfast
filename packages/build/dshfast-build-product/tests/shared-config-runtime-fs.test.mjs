import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SHARED_CONFIG_RUNTIME_FILES } from '../src/vite.mjs';

const baseRoot = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../..'));
const appRequire = createRequire(join(baseRoot, 'apps/web/package.json'));
const { isFileLoadingAllowed, normalizePath, resolveConfig } = appRequire('vite');

function withCleanDevEnv(t) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('DSH_')));
  env.DSH_LOCAL_COMPATIBILITY_DATE = '2026-10-30';
  t.mock.property(process, 'env', env);
}

test('base dev server allows shared runtime modules imported by cloudflare.config.ts while denying config and secret files', async t => {
  withCleanDevEnv(t);
  const config = await resolveConfig({
    configFile: join(baseRoot, 'apps/web/vite.config.ts'),
    logLevel: 'silent',
  }, 'serve');
  const allowed = relativePath => isFileLoadingAllowed(config, normalizePath(resolve(baseRoot, relativePath)));

  for (const runtimeFile of SHARED_CONFIG_RUNTIME_FILES) {
    assert.equal(allowed(runtimeFile), true, `expected shared runtime module to remain loadable: ${runtimeFile}`);
  }
  for (const deniedFile of [
    'apps/web/cloudflare.config.ts',
    'apps/web/.dev.vars',
    'apps/web/.dev.vars.local',
    'apps/web/.env',
    'apps/web/.env.local',
    'apps/web/deployment.local.json',
    'apps/web/scripts/deployment-config.mjs',
    'apps/web/scripts/saas-config.mjs',
    'packages/build/dshfast-build-product/src/cloudflare.mjs',
  ]) {
    assert.equal(allowed(deniedFile), false, `expected sensitive or config-only file to remain denied: ${deniedFile}`);
  }
});

test('downstream consumer dev server allows base shared runtime modules and denies product secrets and config files', async t => {
  withCleanDevEnv(t);
  const productRoot = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-vite-fs-deny-')));
  t.after(() => rmSync(productRoot, { recursive: true, force: true }));
  const write = (relativePath, content) => {
    const target = join(productRoot, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
    return target;
  };

  const consumerBase = join(productRoot, '.submodules/dshfast');
  mkdirSync(join(consumerBase, '.submodules'), { recursive: true });
  for (const entry of [
    'package.json',
    'dsh-source.lock.json',
    'apps/web/cloudflare.config.ts',
    'apps/web/scripts',
    'packages/build',
    'scripts',
    ...SHARED_CONFIG_RUNTIME_FILES,
  ]) {
    cpSync(join(baseRoot, entry), join(consumerBase, entry), {
      recursive: true,
      filter: source => !source.split('/').includes('node_modules'),
    });
  }
  symlinkSync(join(baseRoot, '.submodules/deepseek-harness'), join(consumerBase, '.submodules/deepseek-harness'), 'dir');
  write('dsh.project.json', { version: 1, base: '.submodules/dshfast', namespace: 'consumer-dev' });
  write('dsh.apps.json', { version: 1, default: 'web', apps: [{ id: 'web', path: 'apps/web', platform: 'web' }] });
  write('apps/web/package.json', { name: '@consumer-dev/web', private: true, type: 'module', version: '0.1.0' });
  write('apps/web/composition.profile.json', { client: [] });
  write('apps/web/deployment.example.json', {
    workerName: 'consumer-dev-web',
    authDatabaseName: 'consumer-dev-auth',
    authDatabaseId: '',
    filesBucket: 'consumer-dev-files',
    brandName: 'Consumer Dev',
    authBaseUrl: 'http://localhost:5173',
  });
  write('apps/web/deployment.local.json', {
    workerName: 'consumer-dev-web',
    authDatabaseName: 'consumer-dev-auth',
    authDatabaseId: '',
    filesBucket: 'consumer-dev-files',
    brandName: 'Consumer Dev',
    authBaseUrl: 'http://localhost:5173',
  });
  write('apps/web/.dev.vars', 'AUTH_BASE_URL=http://localhost:5173\nAUTH_SECRET=test-secret\n');
  write('apps/web/src/server.ts', "export { default } from '../../.submodules/dshfast/apps/web/src/server';\n");
  write('apps/web/cloudflare.config.ts', [
    "import * as cf from 'cf/config';",
    "import { fileURLToPath } from 'node:url';",
    "import { createDshCloudflareConfig } from '../../.submodules/dshfast/packages/build/dshfast-build-product/src/cloudflare.mjs';",
    "export default createDshCloudflareConfig(cf, { appRoot: fileURLToPath(new URL('.', import.meta.url)), productRoot: fileURLToPath(new URL('../..', import.meta.url)) });",
  ].join('\n'));
  const viteConfigFile = write('apps/web/vite.config.ts', [
    "import { fileURLToPath } from 'node:url';",
    "import { defineDshViteConfig } from '../../.submodules/dshfast/packages/build/dshfast-build-product/src/vite.mjs';",
    "export default defineDshViteConfig({ appRoot: fileURLToPath(new URL('.', import.meta.url)), productRoot: fileURLToPath(new URL('../..', import.meta.url)) });",
  ].join('\n'));
  symlinkSync(join(baseRoot, 'apps/web/node_modules'), join(productRoot, 'apps/web/node_modules'), 'dir');

  const config = await resolveConfig({ configFile: viteConfigFile, logLevel: 'silent' }, 'serve');
  for (const runtimeFile of SHARED_CONFIG_RUNTIME_FILES) {
    const consumerRuntimePath = normalizePath(join(consumerBase, runtimeFile));
    assert.equal(isFileLoadingAllowed(config, consumerRuntimePath), true, `consumer base shared runtime path must be allowed: ${runtimeFile}`);
  }
  for (const deniedPath of [
    join(productRoot, 'apps/web/cloudflare.config.ts'),
    join(consumerBase, 'apps/web/cloudflare.config.ts'),
    join(productRoot, 'apps/web/.dev.vars'),
    join(productRoot, 'apps/web/.dev.vars.development'),
    join(productRoot, 'apps/web/deployment.local.json'),
    join(productRoot, 'apps/web/.env'),
    join(consumerBase, 'packages/build/dshfast-build-product/src/cloudflare.mjs'),
    join(consumerBase, 'apps/web/scripts/deployment-config.mjs'),
    join(consumerBase, 'apps/web/scripts/saas-config.mjs'),
  ]) {
    assert.equal(isFileLoadingAllowed(config, normalizePath(deniedPath)), false, `consumer file must remain denied: ${deniedPath}`);
  }

  const buildConfig = await resolveConfig({ configFile: viteConfigFile, logLevel: 'silent' }, 'build');
  assert.equal(buildConfig.plugins.some(plugin => plugin.name === 'dshfast:shared-config-runtime-fs'), false, 'serve-only fs filter must not run during build');
});
