import { html } from 'lit';
import meta from '../components/input/input.meta.json' with { type: 'json' };

export default {
  title: 'Componentes/Input',
  tags: ['autodocs'],
  parameters: { docs: { description: { component: meta.description } } },
  argTypes: {
    forceState: { name: 'force-state', control: 'select', options: [undefined, 'hover', 'focus'] },
    disabled: { control: 'boolean' },
  },
  args: { label: 'E-mail', placeholder: 'voce@empresa.com', helper: 'Usaremos para notificações.', error: '', disabled: false },
  render: ({ label, placeholder, helper, error, disabled, forceState }) => html`
    <ds-input label=${label} placeholder=${placeholder} helper=${helper} error=${error || undefined} ?disabled=${disabled} force-state=${forceState ?? ''}></ds-input>`,
};

export const Playground = {};

export const Estados = {
  render: () => html`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:24px">
    ${meta.states.map((s) => html`<div><div style="font-size:12px;color:var(--ds-color-text-muted);margin-bottom:8px">${s.label}</div>
      <ds-input label="E-mail" placeholder="voce@empresa.com" helper="Usaremos para notificações."
        force-state=${s.attrs['force-state'] ?? ''} error=${s.attrs.error ?? undefined} ?disabled=${'disabled' in s.attrs}></ds-input></div>`)}
  </div>`,
};
