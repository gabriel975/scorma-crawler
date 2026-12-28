import { h } from '../dom.js';
import { mountCosmeticsPanel } from '../cosmetics.js';

/** @param {object} proto */
export function applyCosmetics(proto) {
  Object.assign(proto, {
    renderCosmeticsTab(body) {
      body.classList.add('cosmetics-body');
      const page = h('div.cosmetics-tab-page', { 'data-scroll': 'cosmetics' });
      const panel = h('div.panel.cosmetics-panel.cosmetics-inline');
      page.appendChild(panel);
      body.appendChild(page);
      if (!this.cosmeticsSlot || !['outfit', 'hat', 'aura', 'weaponSkin'].includes(this.cosmeticsSlot)) {
        this.cosmeticsSlot = 'outfit';
      }
      mountCosmeticsPanel(panel, {
        showClose: false,
        getSlotTab: () => this.cosmeticsSlot,
        setSlotTab: (slot) => { this.cosmeticsSlot = slot; },
        onChanged: () => this.render(),
      });
    },
  });
}