# {{repo}}

Design system — **tokens** (DTCG), **Web Components**, **Storybook** e artefatos para **web, iOS e Android**.

Este repositório é editado pelo [DS Studio](https://github.com/{{toolRepo}}): designers ajustam tokens e estados na plataforma, e cada entrega chega aqui como pull request, validada pelo CI.

## Estrutura

| Caminho | O que é |
|---|---|
| `dsp.config.json` | Contrato com o DS Studio: marcas, modos, camadas, coleções do Figma, plataformas, repositório |
| `tokens/` | Fonte da verdade. Primitivos → fundação → marca → semânticos (light/dark) → componentes |
| `components/` | Web Components (`<ds-button>`, `<ds-input>`) + `*.meta.json` (estados e anatomia) |
| `stories/`, `.storybook/` | Storybook com toolbar de marca × modo |
| `docs/` | `tokens.md`, `theming.md` e `components/*.md` — gerados por `ds-studio docs` |
| `dist/` | Saída do Style Dictionary (não versionada; gerada no CI) |

## Usar

```bash
npm install
npm run tokens:build     # dist/ para web, iOS e Android
npm run storybook        # http://localhost:6006
```

Na web:

```html
<html data-brand="acme" data-mode="light">
<link rel="stylesheet" href="dist/web/tokens.css" />
<script type="module" src="components/index.js"></script>
<ds-button variant="primary">Salvar</ds-button>
```

## Contribuir

Designers: pelo DS Studio — rode `npm run dev` no repositório do ds-studio e escolha esta pasta em **Workspace**.
Devs: PR normal. O CI roda `ds-studio validate`, o build, a checagem de docs e o Storybook.
