import { html } from 'lit';
import meta from '../components/button/button.meta.json' with { type: 'json' };
import dsp from '../dsp.config.json' with { type: 'json' };
const brandIds = dsp.themes.brands.map((b) => (typeof b === 'string' ? b : b.id));

export default {
  title: 'Componentes/Button',
  tags: ['autodocs'],
  parameters: { docs: { description: { component: meta.description } } },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary', 'danger'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    forceState: { name: 'force-state', control: 'select', options: [undefined, 'hover', 'pressed', 'focus'] },
    disabled: { control: 'boolean' },
    label: { control: 'text' },
  },
  args: { variant: 'primary', size: 'md', disabled: false, label: 'Salvar alterações' },
  render: ({ variant, size, disabled, forceState, label }) => html`
    <ds-button variant=${variant} size=${size} ?disabled=${disabled} force-state=${forceState ?? ''}>${label}</ds-button>`,
};

export const Playground = {};

/** Matriz variante × estado — a mesma que a plataforma usa na documentação. */
export const Estados = {
  render: () => html`
    <table style="border-spacing: 16px 12px; font-size: 12px; color: var(--ds-color-text-secondary)">
      <tr><th></th>${meta.states.map((s) => html`<th style="text-align:left">${s.label}</th>`)}</tr>
      ${meta.dimensions.variant.map((v) => html`<tr>
        <th style="text-align:left">${v}</th>
        ${meta.states.map((s) => html`<td><ds-button variant=${v} force-state=${s.attrs['force-state'] ?? ''} ?disabled=${'disabled' in s.attrs}>Botão</ds-button></td>`)}
      </tr>`)}
    </table>`,
};

export const Tamanhos = {
  render: () => html`<div style="display:flex;gap:12px;align-items:center">
    <ds-button size="sm">Small</ds-button><ds-button size="md">Medium</ds-button><ds-button size="lg">Large</ds-button></div>`,
};

/** Todas as marcas e modos lado a lado (white label). */
export const TodosOsTemas = {
  render: () => html`<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
    ${brandIds.flatMap((b) => dsp.themes.modes.map((m) => html`
      <div data-brand=${b} data-mode=${m} style="background:var(--ds-color-bg-canvas);border:1px solid var(--ds-color-border-default);border-radius:8px;padding:16px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <code style="color:var(--ds-color-text-muted);width:100%">${b} · ${m}</code>
        <ds-button>Primary</ds-button><ds-button variant="secondary">Secondary</ds-button><ds-button variant="danger">Danger</ds-button>
      </div>`))}
  </div>`,
};
