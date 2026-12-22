import { DSElement } from '../base.js';

/**
 * <ds-button variant="primary|secondary|danger" size="sm|md|lg" disabled force-state="hover|pressed|focus">
 * Nenhum valor fixo: tudo vem de --ds-button-* (tokens de componente).
 */
export class DSButton extends DSElement {
  static observedAttributes = ['variant', 'size', 'disabled', 'force-state', 'type'];
  static styles = /* css */ `
    :host { display: inline-flex; }
    button {
      --_bg: var(--ds-button-primary-background-default);
      --_bg-hover: var(--ds-button-primary-background-hover);
      --_bg-pressed: var(--ds-button-primary-background-pressed);
      --_bg-disabled: var(--ds-button-primary-background-disabled);
      --_fg: var(--ds-button-primary-text-default);
      --_fg-disabled: var(--ds-button-primary-text-disabled);
      all: unset;
      box-sizing: border-box;
      display: inline-flex; align-items: center; justify-content: center;
      gap: var(--ds-space-2);
      height: var(--ds-button-md-height);
      padding-inline: var(--ds-button-md-padding-x);
      font-family: var(--ds-typography-body-family);
      font-size: var(--ds-button-md-font-size);
      font-weight: var(--ds-button-font-weight);
      line-height: var(--ds-font-line-height-tight);
      border-radius: var(--ds-button-radius);
      background: var(--_bg);
      color: var(--_fg);
      cursor: pointer;
      user-select: none;
      transition: background-color 120ms ease, box-shadow 120ms ease;
    }
    :host([variant="secondary"]) button {
      --_bg: var(--ds-button-secondary-background-default);
      --_bg-hover: var(--ds-button-secondary-background-hover);
      --_bg-pressed: var(--ds-button-secondary-background-pressed);
      --_bg-disabled: var(--ds-button-secondary-background-disabled);
      --_fg: var(--ds-button-secondary-text-default);
      --_fg-disabled: var(--ds-button-secondary-text-disabled);
    }
    :host([variant="danger"]) button {
      --_bg: var(--ds-button-danger-background-default);
      --_bg-hover: var(--ds-button-danger-background-hover);
      --_bg-pressed: var(--ds-button-danger-background-pressed);
      --_bg-disabled: var(--ds-button-danger-background-disabled);
      --_fg: var(--ds-button-danger-text-default);
      --_fg-disabled: var(--ds-button-danger-text-disabled);
    }
    :host([size="sm"]) button { height: var(--ds-button-sm-height); padding-inline: var(--ds-button-sm-padding-x); font-size: var(--ds-button-sm-font-size); }
    :host([size="lg"]) button { height: var(--ds-button-lg-height); padding-inline: var(--ds-button-lg-padding-x); font-size: var(--ds-button-lg-font-size); }

    /* hover */
    button:hover, :host([force-state="hover"]) button { background: var(--_bg-hover); }
    /* pressed */
    button:active, :host([force-state="pressed"]) button { background: var(--_bg-pressed); }
    /* focus (teclado) */
    button:focus-visible, :host([force-state="focus"]) button {
      outline: var(--ds-button-focus-ring-width) solid var(--ds-button-focus-ring-color);
      outline-offset: var(--ds-button-focus-ring-offset);
    }
    /* disabled */
    :host([disabled]) button { background: var(--_bg-disabled); color: var(--_fg-disabled); cursor: not-allowed; }
    @media (prefers-reduced-motion: reduce) { button { transition: none; } }
  `;
  render() {
    const disabled = this.hasAttribute('disabled');
    this.shadowRoot.replaceChildren(this.css());
    const btn = document.createElement('button');
    btn.type = this.getAttribute('type') ?? 'button';
    btn.disabled = disabled;
    btn.setAttribute('part', 'control');
    btn.append(document.createElement('slot'));
    this.shadowRoot.append(btn);
  }
}
if (!customElements.get('ds-button')) customElements.define('ds-button', DSButton);
