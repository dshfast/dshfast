import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, isAbsolute, join, relative, resolve, sep, win32 } from 'node:path';
import { isPackageExported } from '../conformance/lib.mjs';

const mime = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

/** The exported manifest's icon field is a resource declaration, not a JS import.
 * This is the public readPluginMeta contract documented by @deepseek-ai/dsh-app-boot:
 * a manifest-relative image stays inside its package and is embedded as data.
 * Bundle JavaScript, patches, providers, and app-boot runtime are never evaluated.
 */
export function manifestIcon(directory, manifest) {
  if (typeof manifest.icon !== 'string' || isAbsolute(manifest.icon) || win32.isAbsolute(manifest.icon) || /^[A-Za-z][A-Za-z\d+.-]*:/u.test(manifest.icon)) throw new Error(`${manifest.name}: missing/invalid declared icon`);
  const file = realpathSync(resolve(directory, manifest.icon));
  const local = relative(realpathSync(directory), file);
  if (local === '..' || local.startsWith(`..${sep}`) || isAbsolute(local)) throw new Error(`${manifest.name}: icon escapes the declaring package`);
  const mediaType = mime[extname(file).toLowerCase()];
  const stat = statSync(file);
  if (!mediaType || !stat.isFile() || stat.size > 256 * 1024) throw new Error(`${manifest.name}: invalid declared icon resource`);
  return `data:${mediaType};base64,${readFileSync(file).toString('base64')}`;
}

// Resolve package self-exports without loading runtime modules or trusting symlink targets.
export function readProductPluginMeta({ manifest, path, directoryPath }) {
  const resource = createRequire(path);
  const root = realpathSync(directoryPath);
  function exportedFile(subpath, optional = false) {
    if (!isPackageExported(manifest, './' + subpath)) return undefined;
    let file;
    try { file = realpathSync(resource.resolve(manifest.name + '/' + subpath)); }
    catch (error) {
      // Broad export patterns may match a resource the package does not provide.
      if (optional && ['MODULE_NOT_FOUND', 'ENOENT', 'ENOTDIR'].includes(error.code)) return undefined;
      throw error;
    }
    if (!file.startsWith(root + sep)) throw new Error(`${manifest.name}: ${subpath} resolves outside the declaring package`);
    if (!statSync(file).isFile()) throw new Error(`${manifest.name}: ${subpath} must be a regular file`);
    return file;
  }
  const english = exportedFile('locale/en.json', true);
  const title = {}, description = {};
  if (english) {
    const directory = dirname(english);
    for (const filename of readdirSync(directory).filter(item => item.endsWith('.json')).sort()) {
      const file = exportedFile('locale/' + filename);
      if (!file) continue;
      if (dirname(file) !== directory) throw new Error(`${manifest.name}: ${filename} must share the English locale directory`);
      const language = filename.slice(0, -5).toLowerCase();
      if (!/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/u.test(language)) throw new Error(`${manifest.name}: invalid locale ${filename}`);
      const { meta } = JSON.parse(readFileSync(file, 'utf8'));
      if (meta === undefined) continue;
      if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error(`${manifest.name}: ${filename} meta must be an object`);
      for (const [key, translations] of [['title', title], ['description', description]]) {
        const value = meta[key];
        if (value === undefined) continue;
        if (typeof value !== 'string' || !value.trim() || Object.hasOwn(translations, language)) throw new Error(`${manifest.name}: invalid or duplicate ${filename} meta.${key}`);
        translations[language] = value;
      }
    }
  }
  const manifestFile = manifest.icon === undefined ? undefined : exportedFile('package.json');
  if (manifestFile && manifestFile !== realpathSync(path)) throw new Error(`${manifest.name}: icon declaration requires exporting the package manifest`);
  const icon = manifestFile ? manifestIcon(root, manifest) : undefined;
  for (const [field, translations] of [['title', title], ['description', description]]) {
    if (Object.keys(translations).length && !translations.en) throw new Error(`${manifest.name}: localized ${field} requires English fallback text`);
  }
  if (!title.en && !description.en && !icon) return undefined;
  return { ...(title.en && { title }), ...(description.en && { description }), ...(icon && { icon }) };
}
