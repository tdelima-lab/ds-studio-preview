import '../dist/web/tokens.css';
import '../components/index.js';
import config from '../dsp.config.json' with { type: 'json' };

const { modes, default: def } = config.themes;
// marcas podem ser nomes ou temas derivados ({ id, extends, label })
const brands = config.themes.brands.map((b) => (typeof b === 'string' ? { id: b } : b));

/** Toolbar de marca × modo: troca o tema sem trocar componente (white label). */
export const globalTypes = {
  brand: { description: 'Marca', toolbar: { title: 'Marca', icon: 'paintbrush', items: brands.map((b) => ({ value: b.id, title: b.label ?? b.id, right: b.extends ? `↳ ${b.extends}` : undefined })), dynamicTitle: true } },
  mode: { description: 'Modo', toolbar: { title: 'Modo', icon: 'mirror', items: modes, dynamicTitle: true } },
};
export const initialGlobals = { brand: def.brand, mode: def.mode };

export const decorators = [
  (story, ctx) => {
    const wrap = document.createElement('div');
    wrap.dataset.brand = ctx.globals.brand;
    wrap.dataset.mode = ctx.globals.mode;
    wrap.style.cssText = 'background: var(--ds-color-bg-canvas); color: var(--ds-color-text-primary); padding: 24px; min-height: 100vh; box-sizing: border-box; font-family: var(--ds-typography-body-family)';
    const out = story();
    if (out instanceof Node) wrap.append(out); else { import('lit').then(({ render }) => render(out, wrap)); }
    return wrap;
  },
];

export const parameters = { layout: 'fullscreen', controls: { expanded: true } };
