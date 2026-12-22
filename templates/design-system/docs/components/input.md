# Input `<ds-input>`

> Gerado por `ds-studio docs`. Status: **beta**.

Campo de texto de uma linha com label, texto de apoio e mensagem de erro acessível (aria-invalid + aria-describedby).

```html
<ds-input label="E-mail" placeholder="voce@empresa.com"></ds-input>
```

## Propriedades

| Prop | Tipo | Valores | Padrão |
|---|---|---|---|
| `label` | string |  |  |
| `placeholder` | string |  |  |
| `helper` | string |  |  |
| `error` | string |  |  |
| `disabled` | boolean |  | false |
| `force-state` | enum | hover, focus |  |

## Estados

| Estado | Gatilho |
|---|---|
| Default | Repouso |
| Hover | :hover |
| Focus | :focus-visible |
| Error | atributo error |
| Disabled | atributo disabled |

## Tokens por estado (acme/light)

| Estado | Parte | Propriedade | Token | Valor | Contraste |
|---|---|---|---|---|---|
| Default | background | `background-color` | `input.background.default` | #FFFFFF |  |
| Default | border | `border-color` | `input.border.default` | #71717A | 4.83:1 ✓ |
| Default | text | `color` | `input.text.default` | #09090B | 19.9:1 ✓ |
| Default | placeholder | `color` | `input.text.placeholder` | #71717A | 4.83:1 ✓ |
| Default | radius | `border-radius` | `input.radius` | 6px |  |
| Default | height | `height` | `input.height` | 40px |  |
| Hover | background | `background-color` | `input.background.default` | #FFFFFF |  |
| Hover | border | `border-color` | `input.border.hover` | #52525B | 7.73:1 ✓ |
| Hover | text | `color` | `input.text.default` | #09090B | 19.9:1 ✓ |
| Hover | placeholder | `color` | `input.text.placeholder` | #71717A | 4.83:1 ✓ |
| Hover | radius | `border-radius` | `input.radius` | 6px |  |
| Hover | height | `height` | `input.height` | 40px |  |
| Focus | background | `background-color` | `input.background.default` | #FFFFFF |  |
| Focus | border | `border-color` | `input.border.focus` | #3B82F6 | 3.68:1 ✓ |
| Focus | text | `color` | `input.text.default` | #09090B | 19.9:1 ✓ |
| Focus | placeholder | `color` | `input.text.placeholder` | #71717A | 4.83:1 ✓ |
| Focus | radius | `border-radius` | `input.radius` | 6px |  |
| Focus | height | `height` | `input.height` | 40px |  |
| Error | background | `background-color` | `input.background.default` | #FFFFFF |  |
| Error | border | `border-color` | `input.border.error` | #DC2626 | 4.83:1 ✓ |
| Error | text | `color` | `input.text.default` | #09090B | 19.9:1 ✓ |
| Error | placeholder | `color` | `input.text.placeholder` | #71717A | 4.83:1 ✓ |
| Error | radius | `border-radius` | `input.radius` | 6px |  |
| Error | height | `height` | `input.height` | 40px |  |
| Disabled | background | `background-color` | `input.background.disabled` | #F4F4F5 |  |
| Disabled | border | `border-color` | `input.border.disabled` | #E4E4E7 | 1.15:1 (isento) |
| Disabled | text | `color` | `input.text.disabled` | #A1A1AA | 2.33:1 (isento) |
| Disabled | placeholder | `color` | `input.text.placeholder` | #71717A | 4.4:1 (isento) |
| Disabled | radius | `border-radius` | `input.radius` | 6px |  |
| Disabled | height | `height` | `input.height` | 40px |  |

## Contraste em todos os temas

| Tema | Resultado |
|---|---|
| acme-light | ✓ AA |
| acme-dark | ✓ AA |
| nova-light | ✓ AA |
| nova-dark | ✓ AA |
| acme-black-light | ✓ AA |
| acme-black-dark | ✓ AA |
