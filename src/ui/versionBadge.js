// Persistent version watermark — lives outside #ui so closeAllUi() never removes it.
const VERSION = import.meta.env?.VITE_GAME_VERSION || '0.0.0';
const COMMIT = import.meta.env?.VITE_GAME_COMMIT || 'dev';

export const GAME_VERSION_LABEL = `v${VERSION} (${COMMIT})`;

let mounted = false;

export function mountVersionBadge() {
  if (mounted || typeof document === 'undefined') return;
  if (document.getElementById('version-badge')) {
    mounted = true;
    return;
  }
  const el = document.createElement('div');
  el.id = 'version-badge';
  el.className = 'version-badge';
  el.textContent = GAME_VERSION_LABEL;
  el.setAttribute('aria-hidden', 'true');
  const host = document.getElementById('app') || document.body;
  host.appendChild(el);
  mounted = true;
}
