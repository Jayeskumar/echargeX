/**
 * Resolves the asset-pipeline tool packages (playwright, sharp, opentype.js).
 * They are deliberately NOT dependencies of the app. Resolution order:
 *   1. normal Node resolution from this repo
 *   2. $ASSET_TOOLS (a directory that contains node_modules/, e.g. a scratch npm project)
 *   3. global node_modules (where playwright is usually installed)
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const localRequire = createRequire(import.meta.url);

function globalRoot() {
  try {
    return execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return undefined;
  }
}

export function resolveTool(name, { optional = false } = {}) {
  const attempts = [];
  try {
    return localRequire(name);
  } catch (e) {
    attempts.push(String(e.message).split('\n')[0]);
  }
  const roots = [process.env.ASSET_TOOLS, globalRoot()].filter(Boolean);
  for (const root of roots) {
    try {
      const req = createRequire(join(root, root.endsWith('node_modules') ? '' : 'node_modules', 'noop.js'));
      return req(name);
    } catch (e) {
      attempts.push(String(e.message).split('\n')[0]);
    }
  }
  if (optional) return undefined;
  throw new Error(
    `Cannot resolve "${name}". Install it in a scratch dir and set ASSET_TOOLS=<dir>.\n  ${attempts.join('\n  ')}`,
  );
}
