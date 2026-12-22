# Temas (marca × modo)

Um tema é a combinação de **uma marca** e **um modo**. Os componentes nunca mudam; só os tokens.

| Camada | Arquivo | Varia por |
|---|---|---|
| Primitivos | `tokens/primitives/*.json` | nada |
| Marca | `tokens/brands/{brand}.json` | marca |
| Fundação | `tokens/semantic/base.json` | nada |
| Semânticos | `tokens/semantic/{mode}.json` | modo |
| Componentes | `tokens/components/*.json` | nada (herdam via semânticos) |

Ordem de resolução: primitivos → fundação → marca → semânticos → componentes. A última camada que define um nome vence.

## Na web

```html
<html data-brand="nova" data-mode="dark">
  <link rel="stylesheet" href="{{name}}/tokens.css" />
```

`tokens.css` traz um bloco por tema (`[data-brand][data-mode]`) e o tema padrão também em `:root`.

## Nova marca / white label

1. Crie `tokens/brands/<cliente>.json` sobrescrevendo só `brand.*` (paleta primária, raio de controle, fonte).
2. Adicione a marca em `dsp.config.json` → `themes.brands` e no mapeamento da coleção `Brand` do Figma.
3. Rode a validação: o contraste dos componentes é checado para o novo tema automaticamente.

Nenhum componente novo. Se a marca pede algo que os tokens não expressam, o pedido é um **token novo**, discutido no PR.

## Temas derivados

Um tema pode **derivar** de outro: herda tudo e guarda só o que muda.

```json
"brands": ["acme", "nova", { "id": "acme-black", "extends": "acme", "label": "Acme Black" }]
```

| Arquivo | O que guarda |
|---|---|
| `tokens/brands/acme-black.json` | Overrides da camada de marca (paleta primária, raio, fonte) |
| `tokens/brands/acme-black.dark.json` | Overrides de semânticos só no modo dark deste tema |

Ordem de resolução: primitivos → fundação → `acme` → `acme-black` → semânticos do modo → overrides do tema no modo → componentes. A cadeia pode ter vários níveis (`cliente-x` → `acme-black` → `acme`).

- Mudou a marca-mãe, os derivados acompanham — exceto no que sobrescreveram.
- A validação roda em **cada** tema: um derivado pode quebrar um contraste que o pai respeitava.
- Ciclo (`a → b → a`), pai inexistente e override de token que não existe no pai são apontados por `ds-studio validate`.
- No DS Studio: **Temas → Novo tema derivado**, e na tela Tokens escolha **Só em <tema>** para gravar um override (ou **Voltar ao herdado** para apagá-lo).
