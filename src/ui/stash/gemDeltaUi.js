/**
 * Shared DOM helpers for gem socket before→after delta previews.
 */
import { h } from '../dom.js';
import { previewGemSocketDelta, previewGemOntoArmor } from '../../systems/gemDelta.js';

/** Render a compact list of green/red delta lines. */
export function renderGemDeltaBlock(lines, { emptyText = 'No stat change' } = {}) {
  if (!lines?.length) return h('div.gem-delta', h('div.gem-delta-line.flat', emptyText));
  return h('div.gem-delta',
    lines.map((l) => h('div.gem-delta-line', { cls: l.sign || 'flat' }, l.text)));
}

/**
 * Preview socketing gem into armor; returns DOM node + preview payload.
 */
export function gemDeltaPreviewNode(armor, socketIndex, gemId, equipped, totalsOpts) {
  const preview = previewGemSocketDelta({
    armor, socketIndex, gemId, equipped, totalsOpts,
  });
  const replaced = preview.replaced;
  const head = replaced
    ? h('div.tiny.muted', `Replacing ${replaced.replace(/^gem_/, '').replace(/_/g, ' ')}`)
    : h('div.tiny.muted', 'Empty socket');
  return {
    preview,
    node: h('div.gem-delta-wrap', head, renderGemDeltaBlock(preview.lines || [])),
  };
}

/** Drag-over preview when dropping a gem onto armor (auto-picks socket). */
export function gemDragDeltaNode(armor, gemId, equipped, totalsOpts) {
  const preview = previewGemOntoArmor(armor, gemId, equipped, { totalsOpts });
  return {
    preview,
    node: renderGemDeltaBlock(preview.lines || [], { emptyText: preview.error || 'No stat change' }),
  };
}
