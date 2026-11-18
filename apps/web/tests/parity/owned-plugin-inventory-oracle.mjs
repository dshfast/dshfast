/** Acceptance inventory parsed independently from manifests/profile, never from generated projections. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
const root = resolve(import.meta.dirname, '../../../..');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
export const READONLY_OWNED_BUNDLES = ['dshfast:base', 'dshfast:ai-chat-core', 'dshfast:global', 'dshfast:plugin-management',
  'dshfast:waffo', 'dshfast:email', 'dshfast:google-auth', 'dshfast:account-profile', 'dshfast:user-admin',
  'dshfast:api-keys', 'dshfast:entitlements', 'dshfast:files', 'dshfast:newsletter', 'dshfast:contact',
  'dshfast:notifications', 'dshfast:crisp', 'dshfast:cache', 'dshfast:dashboard'];
export const EDITABLE_OWNED_BUNDLES = ['@dshfast/client-gateway-provider', '@dshfast/cloudflare-think-fetch', '@dshfast/cloudflare-think-memory'];
export const ALL_OWNED_BUNDLES = [...READONLY_OWNED_BUNDLES, ...EDITABLE_OWNED_BUNDLES];
// These names describe the actual service each integration uses. Keep the
// expectations independent of the app metadata and the runtime package prefix.
const CLOUDFLARE_BUNDLE_TITLES = {
  '@dshfast/client-gateway-provider': { en: 'Cloudflare AI Gateway', zh: 'Cloudflare AI Gateway' },
  '@dshfast/cloudflare-think-fetch': { en: 'Cloudflare Think Web Fetch', zh: 'Cloudflare Think 网页抓取' },
  '@dshfast/cloudflare-think-memory': { en: 'Cloudflare Durable Objects Session Memory', zh: 'Cloudflare Durable Objects 会话记忆' },
  'dshfast:cache': { en: 'Cloudflare Workers KV Cache', zh: 'Cloudflare Workers KV 缓存' },
  'dshfast:files': { en: 'Cloudflare R2 File Storage', zh: 'Cloudflare R2 文件存储' },
};
const CLOUDFLARE_COMPONENT_TITLES = {
  '@dshfast/client-gateway-provider': { en: 'Cloudflare AI Gateway Status and Models', zh: 'Cloudflare AI Gateway 状态与模型' },
  '@dshfast/cloudflare-think-ai-gateway': { en: 'Cloudflare AI Gateway Model Requests', zh: 'Cloudflare AI Gateway 模型调用' },
  '@dshfast/client-cache': { en: 'Cloudflare Workers KV Cache Management', zh: 'Cloudflare Workers KV 缓存管理' },
  '@dshfast/cloudflare-worker-cache': { en: 'Cloudflare Workers KV Cache Service', zh: 'Cloudflare Workers KV 缓存服务' },
  '@dshfast/client-files': { en: 'Cloudflare R2 File Management', zh: 'Cloudflare R2 文件管理' },
  '@dshfast/cloudflare-worker-files': CLOUDFLARE_BUNDLE_TITLES['dshfast:files'],
  '@dshfast/cloudflare-think-fetch': CLOUDFLARE_BUNDLE_TITLES['@dshfast/cloudflare-think-fetch'],
  '@dshfast/cloudflare-think-memory': CLOUDFLARE_BUNDLE_TITLES['@dshfast/cloudflare-think-memory'],
  '@dshfast/cloudflare-worker-assets': { en: 'Cloudflare Workers Static Assets', zh: 'Cloudflare Workers 静态资源' },
};
const FUNCTIONAL_COMPONENT_TITLES = {
  '@dshfast/cloudflare-worker-http': { en: 'Request Routing', zh: '请求路由' },
  '@dshfast/cloudflare-worker-auth': { en: 'Account Authentication', zh: '账号认证' },
  '@dshfast/cloudflare-worker-agents': { en: 'Agent Connections', zh: '智能体连接' },
  '@dshfast/cloudflare-worker-session-host': { en: 'Session Service', zh: '会话服务' },
  '@dshfast/cloudflare-worker-session-export': { en: 'Session Export', zh: '会话导出' },
  '@dshfast/cloudflare-worker-wire-rpc': { en: 'Real-Time Communication', zh: '实时通信' },
  '@dshfast/cloudflare-think-deepseek': { en: 'DeepSeek Models (Your API Key)', zh: 'DeepSeek 模型（自有 API 密钥）' },
  '@dshfast/cloudflare-think-attachments': { en: 'Attachment Reader', zh: '附件读取' },
  '@dshfast/cloudflare-think-subagent': { en: 'Subagent (Unavailable)', zh: '子智能体（不可用）' },
  '@dshfast/cloudflare-think-persona': { en: 'Agent Role', zh: '智能体角色' },
  '@dshfast/cloudflare-worker-open-in-app-availability': { en: 'Local App Availability', zh: '本地应用可用性' },
  '@dshfast/cloudflare-worker-permissions': { en: 'Permission Policies', zh: '权限策略' },
  '@dshfast/cloudflare-worker-site-config': { en: 'Site Information', zh: '站点信息' },
  '@dshfast/cloudflare-worker-public-pages': { en: 'Public Page Registry', zh: '公开页面目录' },
  '@dshfast/cloudflare-worker-sitemap': { en: 'Sitemap', zh: '网站地图' },
  '@dshfast/cloudflare-worker-robots': { en: 'Search Engine Crawler Rules', zh: '搜索引擎抓取规则' },
  '@dshfast/cloudflare-worker-manifest': { en: 'Web App Manifest', zh: 'Web 应用清单' },
  '@dshfast/cloudflare-worker-llms': { en: 'AI Reading Guide (llms.txt)', zh: 'AI 阅读指南（llms.txt）' },
  '@dshfast/cloudflare-worker-seo': { en: 'Page Metadata', zh: '页面元数据' },
  '@dshfast/cloudflare-worker-google-analytics': { en: 'Google Analytics 4 Page Views', zh: 'Google Analytics 4 页面浏览统计' },
  '@dshfast/cloudflare-worker-control': { en: 'Plugin Enablement Settings', zh: '插件启停设置' },
};
export const OWNED_BUNDLE_TITLES = {
  ...CLOUDFLARE_BUNDLE_TITLES,
  'dshfast:waffo': { en: 'DshFast Waffo Pancake payments', zh: 'DshFast Waffo Pancake 支付' },
  'dshfast:email': { en: 'DshFast Email', zh: 'DshFast 邮件' },
  'dshfast:google-auth': { en: 'DshFast Google sign-in', zh: 'DshFast Google 登录' },
  'dshfast:account-profile': { en: 'DshFast Account profile', zh: 'DshFast 账号资料' },
  'dshfast:user-admin': { en: 'DshFast User management', zh: 'DshFast 用户管理' },
  'dshfast:api-keys': { en: 'DshFast API keys', zh: 'DshFast API 密钥' },
  'dshfast:entitlements': { en: 'DshFast Plan access', zh: 'DshFast 套餐权限' },
  'dshfast:newsletter': { en: 'DshFast Newsletter', zh: 'DshFast 邮件订阅' },
  'dshfast:contact': { en: 'DshFast Contact', zh: 'DshFast 联系支持' },
  'dshfast:notifications': { en: 'DshFast Notifications', zh: 'DshFast 业务通知' },
  'dshfast:crisp': { en: 'DshFast Crisp support', zh: 'DshFast Crisp 客服' },
  'dshfast:dashboard': { en: 'DshFast Operations', zh: 'DshFast 运营概览' },
  'dshfast:base': { en: 'DshFast Core features', zh: 'DshFast 基础功能' },
  'dshfast:ai-chat-core': { en: 'DshFast AI chat', zh: 'DshFast AI 对话' },
  'dshfast:global': { en: 'DshFast Global', zh: 'DshFast 全局' },
  'dshfast:plugin-management': { en: 'DshFast Plugin management', zh: 'DshFast 插件管理' },
};
export function bundleArtworkBrand(name) {
  return Object.hasOwn(CLOUDFLARE_BUNDLE_TITLES, name) ? 'Cloudflare' : 'DshFast';
}
export function componentArtworkBrand(name) {
  return Object.hasOwn(CLOUDFLARE_COMPONENT_TITLES, name) ? 'Cloudflare' : 'DshFast';
}
export function assertComponentTitle(title, moduleName, locale) {
  const expected = CLOUDFLARE_COMPONENT_TITLES[moduleName] ?? FUNCTIONAL_COMPONENT_TITLES[moduleName];
  if (expected) {
    assert.equal(title, expected[locale], `${moduleName}: expected the reviewed ${locale} display name`);
  } else {
    assert.match(title, /^DshFast (?!Cloudflare |DshFast )\S/u, `${moduleName}: expected a single site brand prefix`);
  }
}
export function assertOwnedComponentNames(rows, expected, locale) {
  assert.deepEqual(rows.map(row => row.id).sort(), expected.rows.map(row => row.entryId).sort(), 'every owned component has one displayed title');
  for (const row of rows) assertComponentTitle(row.title, expected.rows.find(source => source.entryId === row.id).moduleName, locale);
  return Object.fromEntries(rows.map(row => [row.id, row.title]).sort(([a], [b]) => a.localeCompare(b)));
}
export async function readOwnedDetailNames(page, name, locale, expected) {
  const detail = await page.$eval(`[data-plugin-detail="${name}"]`, element => ({ title: element.querySelector('h3')?.textContent.trim(), rows: [...element.querySelectorAll('[data-plugin-row]')].map(row => ({ id: row.getAttribute('data-plugin-row'), title: row.querySelector('[class*="rowId"]')?.textContent.trim() })) }));
  assert.equal(detail.title, OWNED_BUNDLE_TITLES[name][locale], 'bundle detail and main card use the same exact product name');
  assertOwnedComponentNames(detail.rows, expected, locale);
  return detail.rows;
}
export async function assertInventoryNames(page, expectedTitles, expected, locale) {
  const rows = await page.$$eval('[data-plugin-scope] [data-plugin-module]', elements => elements.filter(element => element.getAttribute('data-plugin-module')?.startsWith('@dshfast/')).map(element => ({ id: element.getAttribute('data-plugin-entry'), title: element.querySelector('[class*="cardTitle"]')?.textContent.trim() })));
  const titles = assertOwnedComponentNames(rows, expected, locale);
  assert.deepEqual(titles, expectedTitles, 'all owned names match between component details and the full Settings inventory');
  return titles;
}

export const ownershipLabel = (locale, policy = 'required') => policy === 'deployment'
  ? locale === 'zh' ? '由部署管理' : 'Managed by the deployment'
  : locale === 'zh' ? '应用所需' : 'Required by the app';

export function readOwnedPluginInventory() {
  const profile = json(join(root, 'apps/web/composition.profile.json')).client;
  const packs = readdirSync(join(root, 'packs'), { withFileTypes: true }).filter(row => row.isDirectory()).map(row => json(join(root, 'packs', row.name, 'pack.json')));
  const rows = [];
  for (const [folder, plane, key] of [['client', 'client', 'client'], ['cloudflare-worker', 'worker', 'worker'], ['cloudflare-think', 'think', 'agent']]) {
    for (const directory of readdirSync(join(root, 'packages', folder), { withFileTypes: true }).filter(row => row.isDirectory())) {
      const path = join(root, 'packages', folder, directory.name, 'package.json');
      if (!existsSync(path)) continue;
      const manifest = json(path);
      const metadata = manifest.dshfast?.[key];
      if (!metadata?.id) continue;
      const composed = plane === 'client' ? profile.find(row => row.name === manifest.name) ?? metadata : metadata;
      const memberships = packs.filter(pack => (pack.planes[plane] ?? []).some(row => (typeof row === 'string' ? row : row.name) === manifest.name));
      assert.equal(memberships.length, 1, `${manifest.name}: every real plugin must belong to exactly one pack`);
      const [pack] = memberships;
      const bundle = pack.id === 'gateway-provider' ? EDITABLE_OWNED_BUNDLES[0]
        : pack.id === 'optional-think' ? manifest.name : `dshfast:${pack.id}`;
      rows.push({ entryId: composed.id, moduleName: manifest.name, plane, origin: composed.origin ?? 'custom', enabled: composed.disabled !== true,
        fiberPhase: plane === 'think' || composed.disabled === true ? null : 'active',
        order: composed.order ?? 100, bundle, packId: pack.id });
    }
  }
  rows.sort((a, b) => a.order - b.order || a.entryId.localeCompare(b.entryId));
  assert.equal(new Set(rows.map(row => row.entryId)).size, rows.length);
  assert.deepEqual([...new Set(rows.map(row => row.bundle))].sort(), [...ALL_OWNED_BUNDLES].sort());
  return { rows, bundles: ALL_OWNED_BUNDLES.map(name => ({ name, rows: rows.filter(row => row.bundle === name) })) };
}

export async function assertOwnedBundleCards(page) {
  const locale = await page.evaluate(() => document.documentElement.lang.startsWith('zh') ? 'zh' : 'en');
  const cards = await page.$$eval('[data-plugin-group="bundles"] [data-plugin-package]', elements => elements.map(element => {
    const toggle = element.querySelector('[role="switch"]');
    return { name: element.getAttribute('data-plugin-package'), title: element.querySelector('button[aria-describedby]')?.textContent.trim(), disabled: toggle?.matches(':disabled'), checked: toggle?.getAttribute('aria-checked') === 'true', unavailable: element.querySelector('[data-deployment-unavailable]') !== null };
  }));
  assert.deepEqual(cards.map(card => card.name).sort(), [...ALL_OWNED_BUNDLES].sort(), 'all owned function bundles are visible, independently of management permission');
  for (const card of cards) {
    assert.equal(card.title, OWNED_BUNDLE_TITLES[card.name][locale], 'all installed cards use their reviewed localized names');
    assert.equal(card.disabled, READONLY_OWNED_BUNDLES.includes(card.name));
    assert.equal(card.unavailable, false, 'being required does not make a plugin unavailable');
  }
  return cards;
}

export async function assertReadonlyOwnedDetail(page, name, locale, expected, { policyExplanation = true, hostSection = false } = {}) {
  const detail = await page.$eval(`[data-plugin-detail="${name}"]`, element => ({
    title: element.querySelector('h3')?.textContent.trim(),
    scope: element.querySelector('[data-plugin-management-scope]')?.textContent,
    // Configuration slots may contain editable settings for an administrator;
    // this assertion covers package/component enablement, not their form fields.
    toggles: [...element.querySelectorAll('[class*="detailActions"] > [class*="bundleToggle"] [role="switch"], [data-plugin-row] [role="switch"]')].map(toggle => ({ disabled: toggle.matches(':disabled'), title: toggle.getAttribute('title') })),
    rows: [...element.querySelectorAll('[data-plugin-row]')].map(row => ({ id: row.getAttribute('data-plugin-row'), text: row.textContent, title: row.querySelector('[class*="rowId"]')?.textContent.trim(),
      toggles: [...row.querySelectorAll('[role="switch"]')].map(toggle => ({ disabled: toggle.matches(':disabled'), title: toggle.getAttribute('title') })) })),
    statuses: [...element.querySelectorAll(':scope > p[role="status"]')].map(element => ({ text: element.textContent.trim(), color: getComputedStyle(element).color })),
  }));
  assert.equal(detail.title, OWNED_BUNDLE_TITLES[name][locale]);
  assert.deepEqual(detail.rows.map(row => row.id).sort(), expected.rows.map(row => row.entryId).sort(), `${name}: all declared components remain inspectable`);
  assert.ok(detail.toggles.length > 0 && detail.toggles.every(toggle => toggle.disabled), 'required bundles and components have no editable switches');
  if (policyExplanation) {
    assert.equal(detail.toggles[0].title, ownershipLabel(locale));
    assert.ok(detail.statuses.some(status => status.text === ownershipLabel(locale)), 'normal ownership is explained in detail');
  }
  if (hostSection) {
    assert.ok(detail.scope?.includes(ownershipLabel(locale)), 'detail slot receives the validated ownership policy');
    assert.ok(detail.scope?.includes(locale === 'zh' ? '此功能由应用统一管理，不能在这里停用。' : 'Managed as part of the app. It cannot be switched off here.'), 'scope explains required app functionality rather than a client-only restart setting');
  }
  for (const row of detail.rows) {
    const source = expected.rows.find(candidate => candidate.entryId === row.id);
    assertComponentTitle(row.title, source.moduleName, locale);
    assert.ok(row.text.includes(source.moduleName), 'real technical identity remains in official details');
    if (policyExplanation) for (const toggle of row.toggles) assert.equal(toggle.title, ownershipLabel(locale, source.plane === 'worker' ? 'deployment' : 'required'));
  }
  return detail;
}
