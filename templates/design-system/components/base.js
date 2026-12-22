// Base comum: estados forçáveis para documentação/testes visuais.
// `force-state="hover|pressed|focus"` aplica o mesmo estilo do estado real, sem interação.
export const FORCEABLE = ['default', 'hover', 'pressed', 'focus'];

export class DSElement extends HTMLElement {
  static styles = '';
  constructor() {
    super();
    this.attachShadow({ mode: 'open', delegatesFocus: true });
  }
  connectedCallback() { this.render(); }
  attributeChangedCallback() { if (this.isConnected) this.render(); }
  css() {
    const sheet = document.createElement('style');
    sheet.textContent = this.constructor.styles;
    return sheet;
  }
}
