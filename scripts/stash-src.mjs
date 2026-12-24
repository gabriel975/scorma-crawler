/**
 * Concatenate the Stash UI coordinator + modular views for static string tests.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readStashSource(root = ROOT) {
  const parts = [fs.readFileSync(path.join(root, 'src/ui/stash.js'), 'utf8')];
  const dir = path.join(root, 'src/ui/stash');
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith('.js')) continue;
      parts.push(fs.readFileSync(path.join(dir, name), 'utf8'));
    }
  }
  return parts.join('\n');
}
