# Button `<ds-button>`

> Gerado por `ds-studio docs`. Status: **beta**.

Dispara uma ação. Use primary para a ação principal da tela (uma por contexto), secondary para ações de apoio e danger para ações destrutivas.

```html
<ds-button variant="primary">Salvar</ds-button>
```

## Propriedades

| Prop | Tipo | Valores | Padrão |
|---|---|---|---|
| `variant` | enum | primary, secondary, danger | primary |
| `size` | enum | sm, md, lg | md |
| `disabled` | boolean |  | false |
| `force-state` | enum | hover, pressed, focus |  |

## Estados

| Estado | Gatilho |
|---|---|
| Default | Repouso |
| Hover | :hover |
| Pressed | :active |
| Focus | :focus-visible (teclado) |
| Disabled | atributo disabled |

## Tokens por estado (acme/light)

### variant: primary

| Estado | Parte | Propriedade | Token | Valor | Contraste |
|---|---|---|---|---|---|
| Default | background | `background-color` | `button.primary.background.default` | #2563EB |  |
| Default | label | `color` | `button.primary.text.default` | #FFFFFF | 5.17:1 ✓ |
| Default | radius | `border-radius` | `button.radius` | 6px |  |
| Default | height | `height` | `button.md.height` | 40px |  |
| Default | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Default | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Hover | background | `background-color` | `button.primary.background.hover` | #1D4ED8 |  |
| Hover | label | `color` | `button.primary.text.default` | #FFFFFF | 6.7:1 ✓ |
| Hover | radius | `border-radius` | `button.radius` | 6px |  |
| Hover | height | `height` | `button.md.height` | 40px |  |
| Hover | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Hover | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Pressed | background | `background-color` | `button.primary.background.pressed` | #1E40AF |  |
| Pressed | label | `color` | `button.primary.text.default` | #FFFFFF | 8.72:1 ✓ |
| Pressed | radius | `border-radius` | `button.radius` | 6px |  |
| Pressed | height | `height` | `button.md.height` | 40px |  |
| Pressed | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Pressed | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Focus | background | `background-color` | `button.primary.background.default` | #2563EB |  |
| Focus | label | `color` | `button.primary.text.default` | #FFFFFF | 5.17:1 ✓ |
| Focus | focus-ring | `outline-color` | `button.focus.ring.color` | #3B82F6 |  |
| Focus | focus-ring-width | `outline-width` | `button.focus.ring.width` | 2px |  |
| Focus | radius | `border-radius` | `button.radius` | 6px |  |
| Focus | height | `height` | `button.md.height` | 40px |  |
| Focus | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Focus | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Disabled | background | `background-color` | `button.primary.background.disabled` | #E4E4E7 |  |
| Disabled | label | `color` | `button.primary.text.disabled` | #A1A1AA | 2.02:1 (isento) |
| Disabled | radius | `border-radius` | `button.radius` | 6px |  |
| Disabled | height | `height` | `button.md.height` | 40px |  |
| Disabled | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Disabled | font-weight | `font-weight` | `button.font-weight` | 500 |  |

### variant: secondary

| Estado | Parte | Propriedade | Token | Valor | Contraste |
|---|---|---|---|---|---|
| Default | background | `background-color` | `button.secondary.background.default` | #F4F4F5 |  |
| Default | label | `color` | `button.secondary.text.default` | #09090B | 18.1:1 ✓ |
| Default | radius | `border-radius` | `button.radius` | 6px |  |
| Default | height | `height` | `button.md.height` | 40px |  |
| Default | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Default | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Hover | background | `background-color` | `button.secondary.background.hover` | #E4E4E7 |  |
| Hover | label | `color` | `button.secondary.text.default` | #09090B | 15.68:1 ✓ |
| Hover | radius | `border-radius` | `button.radius` | 6px |  |
| Hover | height | `height` | `button.md.height` | 40px |  |
| Hover | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Hover | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Pressed | background | `background-color` | `button.secondary.background.pressed` | #D4D4D8 |  |
| Pressed | label | `color` | `button.secondary.text.default` | #09090B | 13.46:1 ✓ |
| Pressed | radius | `border-radius` | `button.radius` | 6px |  |
| Pressed | height | `height` | `button.md.height` | 40px |  |
| Pressed | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Pressed | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Focus | background | `background-color` | `button.secondary.background.default` | #F4F4F5 |  |
| Focus | label | `color` | `button.secondary.text.default` | #09090B | 18.1:1 ✓ |
| Focus | focus-ring | `outline-color` | `button.focus.ring.color` | #3B82F6 |  |
| Focus | focus-ring-width | `outline-width` | `button.focus.ring.width` | 2px |  |
| Focus | radius | `border-radius` | `button.radius` | 6px |  |
| Focus | height | `height` | `button.md.height` | 40px |  |
| Focus | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Focus | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Disabled | background | `background-color` | `button.secondary.background.disabled` | #F4F4F5 |  |
| Disabled | label | `color` | `button.secondary.text.disabled` | #A1A1AA | 2.33:1 (isento) |
| Disabled | radius | `border-radius` | `button.radius` | 6px |  |
| Disabled | height | `height` | `button.md.height` | 40px |  |
| Disabled | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Disabled | font-weight | `font-weight` | `button.font-weight` | 500 |  |

### variant: danger

| Estado | Parte | Propriedade | Token | Valor | Contraste |
|---|---|---|---|---|---|
| Default | background | `background-color` | `button.danger.background.default` | #DC2626 |  |
| Default | label | `color` | `button.danger.text.default` | #FFFFFF | 4.83:1 ✓ |
| Default | radius | `border-radius` | `button.radius` | 6px |  |
| Default | height | `height` | `button.md.height` | 40px |  |
| Default | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Default | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Hover | background | `background-color` | `button.danger.background.hover` | #B91C1C |  |
| Hover | label | `color` | `button.danger.text.default` | #FFFFFF | 6.47:1 ✓ |
| Hover | radius | `border-radius` | `button.radius` | 6px |  |
| Hover | height | `height` | `button.md.height` | 40px |  |
| Hover | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Hover | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Pressed | background | `background-color` | `button.danger.background.pressed` | #991B1B |  |
| Pressed | label | `color` | `button.danger.text.default` | #FFFFFF | 8.31:1 ✓ |
| Pressed | radius | `border-radius` | `button.radius` | 6px |  |
| Pressed | height | `height` | `button.md.height` | 40px |  |
| Pressed | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Pressed | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Focus | background | `background-color` | `button.danger.background.default` | #DC2626 |  |
| Focus | label | `color` | `button.danger.text.default` | #FFFFFF | 4.83:1 ✓ |
| Focus | focus-ring | `outline-color` | `button.focus.ring.color` | #3B82F6 |  |
| Focus | focus-ring-width | `outline-width` | `button.focus.ring.width` | 2px |  |
| Focus | radius | `border-radius` | `button.radius` | 6px |  |
| Focus | height | `height` | `button.md.height` | 40px |  |
| Focus | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Focus | font-weight | `font-weight` | `button.font-weight` | 500 |  |
| Disabled | background | `background-color` | `button.danger.background.disabled` | #E4E4E7 |  |
| Disabled | label | `color` | `button.danger.text.disabled` | #A1A1AA | 2.02:1 (isento) |
| Disabled | radius | `border-radius` | `button.radius` | 6px |  |
| Disabled | height | `height` | `button.md.height` | 40px |  |
| Disabled | padding-x | `padding-inline` | `button.md.padding-x` | 16px |  |
| Disabled | font-weight | `font-weight` | `button.font-weight` | 500 |  |

## Contraste em todos os temas

| Tema | Resultado |
|---|---|
| acme-light | ✓ AA |
| acme-dark | ✓ AA |
| nova-light | ✓ AA |
| nova-dark | ✓ AA |
| acme-black-light | ✓ AA |
| acme-black-dark | ✓ AA |
