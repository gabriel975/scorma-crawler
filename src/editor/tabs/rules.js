import { el, clear, fieldRow, numInput, textInput, btn } from '../util.js';
import { RULES_DEFAULTS, getRules } from '../../data/rules.js';
import { setRulesPatch, resetRulesSection } from '../store.js';

function walk(obj, path, into) {
  for (const [k, v] of Object.entries(obj)) {
    const p = path ? `${path}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, p, into);
    else into.push([p, v, k]);
  }
}

function setAt(partial, path, value) {
  const parts = path.split('.');
  let cur = partial;
  for (let i = 0; i < parts.length - 1; i++) {
    cur[parts[i]] = cur[parts[i]] || {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

export function renderRulesTab(root) {
  clear(root);
  root.appendChild(el('div', { class: 'ed-muted' }, 'Gameplay constants (defaults unchanged until you edit). Live via RULES proxy.'));
  root.appendChild(el('div', { class: 'ed-row' },
    btn('Reset all rules', () => { resetRulesSection(null); redraw(); }, 'danger'),
  ));
  const body = el('div');
  root.appendChild(body);

  function redraw() {
    clear(body);
    const live = getRules();
    for (const section of Object.keys(RULES_DEFAULTS)) {
      body.appendChild(el('h3', {}, section));
      body.appendChild(btn(`Reset ${section}`, () => { resetRulesSection(section); redraw(); }));
      const fields = [];
      walk(RULES_DEFAULTS[section], section, fields);
      for (const [path, def] of fields) {
        const parts = path.split('.');
        let cur = live;
        for (const p of parts) cur = cur?.[p];
        const val = cur ?? def;
        let input;
        if (typeof def === 'number') {
          input = numInput(val, (n) => { const patch = {}; setAt(patch, path, n); setRulesPatch(patch); }, { step: Number.isInteger(def) ? 1 : 0.01 });
        } else if (typeof def === 'boolean') {
          input = el('input', { type: 'checkbox' });
          input.checked = !!val;
          input.addEventListener('change', () => { const patch = {}; setAt(patch, path, input.checked); setRulesPatch(patch); });
        } else {
          input = textInput(typeof val === 'object' ? JSON.stringify(val) : String(val ?? ''), (s) => {
            let v = s;
            try { v = JSON.parse(s); } catch (e) { /* keep string */ }
            const patch = {};
            setAt(patch, path, v);
            setRulesPatch(patch);
          });
        }
        body.appendChild(fieldRow(path, input));
      }
    }
  }
  redraw();
}
