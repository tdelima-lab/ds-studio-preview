import { DSElement } from '../base.js';

/**
 * <ds-input label="E-mail" placeholder="voce@empresa.com" helper="" error="Mensagem" disabled force-state="hover|focus">
 */
export class DSInput extends DSElement {
  static observedAttributes = ['label', 'placeholder', 'helper', 'error', 'disabled', 'value', 'force-state', 'type'];
  static styles = /* css */ `
    :host { display: inline-flex; flex-direction: column; gap: var(--ds-space-inset-xs); font-family: var(--ds-typography-body-family); min-width: 16rem; }
    label { color: var(--ds-input-label-color); font-size: var(--ds-input-font-size); font-weight: var(--ds-input-label-weight); }
    input {
      all: unset; box-sizing: border-box;
      height: var(--ds-input-height);
      padding-inline: var(--ds-input-padding-x);
      font-size: var(--ds-input-font-size);
      color: var(--ds-input-text-default);
      background: var(--ds-input-background-default);
      border: var(--ds-border-width-thin) solid var(--ds-input-border-default);
      border-radius: var(--ds-input-radius);
      transition: border-color 120ms ease, box-shadow 120ms ease;
    }
    input::placeholder { color: var(--ds-input-text-placeholder); }
    input:hover, :host([force-state="hover"]) input { border-color: var(--ds-input-border-hover); }
    input:focus-visible, :host([force-state="focus"]) input {
      border-color: var(--ds-input-border-focus);
      box-shadow: 0 0 0 var(--ds-input-focus-ring-width) var(--ds-input-border-focus);
    }
    :host([error]) input { border-color: var(--ds-input-border-error); }
    :host([error]) input:focus-visible, :host([error][force-state="focus"]) input { box-shadow: 0 0 0 var(--ds-input-focus-ring-width) var(--ds-input-border-error); }
    :host([disabled]) input { background: var(--ds-input-background-disabled); color: var(--ds-input-text-disabled); border-color: var(--ds-input-border-disabled); cursor: not-allowed; }
    .msg { font-size: var(--ds-font-size-xs); color: var(--ds-input-text-helper); }
    :host([error]) .msg { color: var(--ds-input-text-error); }
  `;
  render() {
    const id = 'f';
    const label = this.getAttribute('label');
    const error = this.getAttribute('error');
    const helper = this.getAttribute('helper');
    this.shadowRoot.replaceChildren(this.css());
    if (label) { const l = document.createElement('label'); l.htmlFor = id; l.textContent = label; this.shadowRoot.append(l); }
    const input = document.createElement('input');
    input.id = id;
    input.type = this.getAttribute('type') ?? 'text';
    input.placeholder = this.getAttribute('placeholder') ?? '';
    input.value = this.getAttribute('value') ?? '';
    input.disabled = this.hasAttribute('disabled');
    input.setAttribute('part', 'control');
    if (error) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'm'); }
    this.shadowRoot.append(input);
    const msgText = error || helper;
    if (msgText) { const m = document.createElement('span'); m.id = 'm'; m.className = 'msg'; m.textContent = msgText; this.shadowRoot.append(m); }
  }
}
if (!customElements.get('ds-input')) customElements.define('ds-input', DSInput);
