# Tokens

> Gerado por `ds-studio docs` — não editar à mão.

Arquitetura: **primitivos → marca → semânticos (por modo) → componentes**. Temas: `acme-light`, `acme-dark`, `nova-light`, `nova-dark`, `acme-black-light`, `acme-black-dark`.

## Primitivos

### `tokens/primitives/border.json`

| Token | Tipo | Valor |
|---|---|---|
| `border.width.thin` | dimension | 1px |
| `border.width.thick` | dimension | 2px |

### `tokens/primitives/color.json`

| Token | Tipo | Valor |
|---|---|---|
| `color.neutral.0` | color | #FFFFFF |
| `color.neutral.50` | color | #FAFAFA |
| `color.neutral.100` | color | #F4F4F5 |
| `color.neutral.200` | color | #E4E4E7 |
| `color.neutral.300` | color | #D4D4D8 |
| `color.neutral.400` | color | #A1A1AA |
| `color.neutral.500` | color | #71717A |
| `color.neutral.600` | color | #52525B |
| `color.neutral.700` | color | #3F3F46 |
| `color.neutral.800` | color | #27272A |
| `color.neutral.900` | color | #18181B |
| `color.neutral.950` | color | #09090B |
| `color.blue.50` | color | #EFF6FF |
| `color.blue.100` | color | #DBEAFE |
| `color.blue.200` | color | #BFDBFE |
| `color.blue.300` | color | #93C5FD |
| `color.blue.400` | color | #60A5FA |
| `color.blue.500` | color | #3B82F6 |
| `color.blue.600` | color | #2563EB |
| `color.blue.700` | color | #1D4ED8 |
| `color.blue.800` | color | #1E40AF |
| `color.blue.900` | color | #1E3A8A |
| `color.violet.50` | color | #F5F3FF |
| `color.violet.100` | color | #EDE9FE |
| `color.violet.200` | color | #DDD6FE |
| `color.violet.300` | color | #C4B5FD |
| `color.violet.400` | color | #A78BFA |
| `color.violet.500` | color | #8B5CF6 |
| `color.violet.600` | color | #7C3AED |
| `color.violet.700` | color | #6D28D9 |
| `color.violet.800` | color | #5B21B6 |
| `color.violet.900` | color | #4C1D95 |
| `color.green.50` | color | #F0FDF4 |
| `color.green.100` | color | #DCFCE7 |
| `color.green.500` | color | #22C55E |
| `color.green.600` | color | #16A34A |
| `color.green.700` | color | #15803D |
| `color.green.900` | color | #14532D |
| `color.red.50` | color | #FEF2F2 |
| `color.red.100` | color | #FEE2E2 |
| `color.red.400` | color | #F87171 |
| `color.red.500` | color | #EF4444 |
| `color.red.600` | color | #DC2626 |
| `color.red.700` | color | #B91C1C |
| `color.red.800` | color | #991B1B |
| `color.red.900` | color | #7F1D1D |
| `color.amber.50` | color | #FFFBEB |
| `color.amber.100` | color | #FEF3C7 |
| `color.amber.500` | color | #F59E0B |
| `color.amber.600` | color | #D97706 |
| `color.amber.700` | color | #B45309 |
| `color.amber.900` | color | #78350F |

### `tokens/primitives/font.json`

| Token | Tipo | Valor |
|---|---|---|
| `font.family.sans` | fontFamily | Inter, system-ui, sans-serif |
| `font.family.display` | fontFamily | "Plus Jakarta Sans", Inter, system-ui, sans-serif |
| `font.family.mono` | fontFamily | "JetBrains Mono", ui-monospace, monospace |
| `font.weight.regular` | fontWeight | 400 |
| `font.weight.medium` | fontWeight | 500 |
| `font.weight.semibold` | fontWeight | 600 |
| `font.weight.bold` | fontWeight | 700 |
| `font.size.xs` | dimension | 12px |
| `font.size.sm` | dimension | 14px |
| `font.size.md` | dimension | 16px |
| `font.size.lg` | dimension | 18px |
| `font.size.xl` | dimension | 20px |
| `font.size.2xl` | dimension | 24px |
| `font.line-height.tight` | number | 1.2 |
| `font.line-height.normal` | number | 1.5 |

### `tokens/primitives/radius.json`

| Token | Tipo | Valor |
|---|---|---|
| `radius.none` | dimension | 0px |
| `radius.xs` | dimension | 2px |
| `radius.sm` | dimension | 4px |
| `radius.md` | dimension | 6px |
| `radius.lg` | dimension | 8px |
| `radius.xl` | dimension | 12px |
| `radius.full` | dimension | 9999px |

### `tokens/primitives/space.json`

| Token | Tipo | Valor |
|---|---|---|
| `space.0` | dimension | 0px |
| `space.1` | dimension | 4px |
| `space.2` | dimension | 8px |
| `space.3` | dimension | 12px |
| `space.4` | dimension | 16px |
| `space.5` | dimension | 20px |
| `space.6` | dimension | 24px |
| `space.8` | dimension | 32px |
| `space.10` | dimension | 40px |
| `space.12` | dimension | 48px |

## Marca

### `tokens/brands/acme-black.json`

| Token | Tipo | Valor |
|---|---|---|
| `brand.primary.500` | color | {color.neutral.500} |
| `brand.primary.600` | color | {color.neutral.600} |
| `brand.primary.700` | color | {color.neutral.700} |
| `brand.primary.800` | color | {color.neutral.800} |
| `brand.primary.900` | color | {color.neutral.900} |
| `brand.radius.control` | dimension | {radius.none} |

### `tokens/brands/acme.json`

| Token | Tipo | Valor |
|---|---|---|
| `brand.primary.50` | color | {color.blue.50} |
| `brand.primary.100` | color | {color.blue.100} |
| `brand.primary.200` | color | {color.blue.200} |
| `brand.primary.300` | color | {color.blue.300} |
| `brand.primary.400` | color | {color.blue.400} |
| `brand.primary.500` | color | {color.blue.500} |
| `brand.primary.600` | color | {color.blue.600} |
| `brand.primary.700` | color | {color.blue.700} |
| `brand.primary.800` | color | {color.blue.800} |
| `brand.primary.900` | color | {color.blue.900} |
| `brand.radius.control` | dimension | {radius.md} |
| `brand.font.family` | fontFamily | {font.family.sans} |

### `tokens/brands/nova.json`

| Token | Tipo | Valor |
|---|---|---|
| `brand.primary.50` | color | {color.violet.50} |
| `brand.primary.100` | color | {color.violet.100} |
| `brand.primary.200` | color | {color.violet.200} |
| `brand.primary.300` | color | {color.violet.300} |
| `brand.primary.400` | color | {color.violet.400} |
| `brand.primary.500` | color | {color.violet.500} |
| `brand.primary.600` | color | {color.violet.600} |
| `brand.primary.700` | color | {color.violet.700} |
| `brand.primary.800` | color | {color.violet.800} |
| `brand.primary.900` | color | {color.violet.900} |
| `brand.radius.control` | dimension | {radius.xl} |
| `brand.font.family` | fontFamily | {font.family.display} |

## Fundação (semântico sem modo)

### `tokens/semantic/base.json`

| Token | Tipo | Valor |
|---|---|---|
| `space-inset.xs` | dimension | {space.1} |
| `space-inset.sm` | dimension | {space.2} |
| `space-inset.md` | dimension | {space.3} |
| `space-inset.lg` | dimension | {space.4} |
| `space-stack.sm` | dimension | {space.2} |
| `space-stack.md` | dimension | {space.4} |
| `space-stack.lg` | dimension | {space.6} |
| `shape.control` | dimension | {brand.radius.control} |
| `shape.surface` | dimension | {radius.lg} |
| `focus.ring.width` | dimension | {border.width.thick} |
| `focus.ring.offset` | dimension | {border.width.thick} |
| `typography.body.family` | fontFamily | {brand.font.family} |
| `typography.body.size` | dimension | {font.size.sm} |
| `typography.label.weight` | fontWeight | {font.weight.medium} |

## Semânticos (por modo)

### color

| Token | CSS | acme-light | acme-dark | nova-light | nova-dark | acme-black-light | acme-black-dark |
|---|---|---|---|---|---|---|---|
| `color.focus.ring` | `--ds-color-focus-ring` | #3B82F6 | #60A5FA | #8B5CF6 | #A78BFA | #71717A | #E4E4E7 |

## Componentes

### button

| Token | CSS | acme-light | acme-dark | nova-light | nova-dark | acme-black-light | acme-black-dark |
|---|---|---|---|---|---|---|---|
| `button.primary.background.default` | `--ds-button-primary-background-default` | #2563EB | #2563EB | #7C3AED | #7C3AED | #52525B | #52525B |
| `button.primary.background.hover` | `--ds-button-primary-background-hover` | #1D4ED8 | #1D4ED8 | #6D28D9 | #6D28D9 | #3F3F46 | #3F3F46 |
| `button.primary.background.pressed` | `--ds-button-primary-background-pressed` | #1E40AF | #1E40AF | #5B21B6 | #5B21B6 | #27272A | #27272A |
| `button.primary.background.disabled` | `--ds-button-primary-background-disabled` | #E4E4E7 | #27272A | #E4E4E7 | #27272A | #E4E4E7 | #27272A |
| `button.primary.text.default` | `--ds-button-primary-text-default` | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF |
| `button.primary.text.disabled` | `--ds-button-primary-text-disabled` | #A1A1AA | #52525B | #A1A1AA | #52525B | #A1A1AA | #52525B |
| `button.secondary.background.default` | `--ds-button-secondary-background-default` | #F4F4F5 | #27272A | #F4F4F5 | #27272A | #F4F4F5 | #27272A |
| `button.secondary.background.hover` | `--ds-button-secondary-background-hover` | #E4E4E7 | #3F3F46 | #E4E4E7 | #3F3F46 | #E4E4E7 | #3F3F46 |
| `button.secondary.background.pressed` | `--ds-button-secondary-background-pressed` | #D4D4D8 | #52525B | #D4D4D8 | #52525B | #D4D4D8 | #52525B |
| `button.secondary.background.disabled` | `--ds-button-secondary-background-disabled` | #F4F4F5 | #18181B | #F4F4F5 | #18181B | #F4F4F5 | #18181B |
| `button.secondary.text.default` | `--ds-button-secondary-text-default` | #09090B | #FAFAFA | #09090B | #FAFAFA | #09090B | #FAFAFA |
| `button.secondary.text.disabled` | `--ds-button-secondary-text-disabled` | #A1A1AA | #52525B | #A1A1AA | #52525B | #A1A1AA | #52525B |
| `button.danger.background.default` | `--ds-button-danger-background-default` | #DC2626 | #DC2626 | #DC2626 | #DC2626 | #DC2626 | #DC2626 |
| `button.danger.background.hover` | `--ds-button-danger-background-hover` | #B91C1C | #B91C1C | #B91C1C | #B91C1C | #B91C1C | #B91C1C |
| `button.danger.background.pressed` | `--ds-button-danger-background-pressed` | #991B1B | #991B1B | #991B1B | #991B1B | #991B1B | #991B1B |
| `button.danger.background.disabled` | `--ds-button-danger-background-disabled` | #E4E4E7 | #27272A | #E4E4E7 | #27272A | #E4E4E7 | #27272A |
| `button.danger.text.default` | `--ds-button-danger-text-default` | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF |
| `button.danger.text.disabled` | `--ds-button-danger-text-disabled` | #A1A1AA | #52525B | #A1A1AA | #52525B | #A1A1AA | #52525B |
| `button.focus.ring.color` | `--ds-button-focus-ring-color` | #3B82F6 | #60A5FA | #8B5CF6 | #A78BFA | #71717A | #E4E4E7 |
| `button.focus.ring.width` | `--ds-button-focus-ring-width` | 2px | 2px | 2px | 2px | 2px | 2px |
| `button.focus.ring.offset` | `--ds-button-focus-ring-offset` | 2px | 2px | 2px | 2px | 2px | 2px |
| `button.radius` | `--ds-button-radius` | 6px | 6px | 12px | 12px | 0px | 0px |
| `button.font-weight` | `--ds-button-font-weight` | 500 | 500 | 500 | 500 | 500 | 500 |
| `button.sm.height` | `--ds-button-sm-height` | 32px | 32px | 32px | 32px | 32px | 32px |
| `button.sm.padding-x` | `--ds-button-sm-padding-x` | 12px | 12px | 12px | 12px | 12px | 12px |
| `button.sm.font-size` | `--ds-button-sm-font-size` | 12px | 12px | 12px | 12px | 12px | 12px |
| `button.md.height` | `--ds-button-md-height` | 40px | 40px | 40px | 40px | 40px | 40px |
| `button.md.padding-x` | `--ds-button-md-padding-x` | 16px | 16px | 16px | 16px | 16px | 16px |
| `button.md.font-size` | `--ds-button-md-font-size` | 14px | 14px | 14px | 14px | 14px | 14px |
| `button.lg.height` | `--ds-button-lg-height` | 48px | 48px | 48px | 48px | 48px | 48px |
| `button.lg.padding-x` | `--ds-button-lg-padding-x` | 24px | 24px | 24px | 24px | 24px | 24px |
| `button.lg.font-size` | `--ds-button-lg-font-size` | 16px | 16px | 16px | 16px | 16px | 16px |

### input

| Token | CSS | acme-light | acme-dark | nova-light | nova-dark | acme-black-light | acme-black-dark |
|---|---|---|---|---|---|---|---|
| `input.background.default` | `--ds-input-background-default` | #FFFFFF | #09090B | #FFFFFF | #09090B | #FFFFFF | #09090B |
| `input.background.disabled` | `--ds-input-background-disabled` | #F4F4F5 | #27272A | #F4F4F5 | #27272A | #F4F4F5 | #27272A |
| `input.border.default` | `--ds-input-border-default` | #71717A | #71717A | #71717A | #71717A | #71717A | #71717A |
| `input.border.hover` | `--ds-input-border-hover` | #52525B | #D4D4D8 | #52525B | #D4D4D8 | #52525B | #D4D4D8 |
| `input.border.focus` | `--ds-input-border-focus` | #3B82F6 | #60A5FA | #8B5CF6 | #A78BFA | #71717A | #E4E4E7 |
| `input.border.error` | `--ds-input-border-error` | #DC2626 | #DC2626 | #DC2626 | #DC2626 | #DC2626 | #DC2626 |
| `input.border.disabled` | `--ds-input-border-disabled` | #E4E4E7 | #27272A | #E4E4E7 | #27272A | #E4E4E7 | #27272A |
| `input.text.default` | `--ds-input-text-default` | #09090B | #FAFAFA | #09090B | #FAFAFA | #09090B | #FAFAFA |
| `input.text.placeholder` | `--ds-input-text-placeholder` | #71717A | #A1A1AA | #71717A | #A1A1AA | #71717A | #A1A1AA |
| `input.text.disabled` | `--ds-input-text-disabled` | #A1A1AA | #52525B | #A1A1AA | #52525B | #A1A1AA | #52525B |
| `input.text.helper` | `--ds-input-text-helper` | #52525B | #D4D4D8 | #52525B | #D4D4D8 | #52525B | #D4D4D8 |
| `input.text.error` | `--ds-input-text-error` | #DC2626 | #DC2626 | #DC2626 | #DC2626 | #DC2626 | #DC2626 |
| `input.label.color` | `--ds-input-label-color` | #09090B | #FAFAFA | #09090B | #FAFAFA | #09090B | #FAFAFA |
| `input.label.weight` | `--ds-input-label-weight` | 500 | 500 | 500 | 500 | 500 | 500 |
| `input.radius` | `--ds-input-radius` | 6px | 6px | 12px | 12px | 0px | 0px |
| `input.height` | `--ds-input-height` | 40px | 40px | 40px | 40px | 40px | 40px |
| `input.padding-x` | `--ds-input-padding-x` | 12px | 12px | 12px | 12px | 12px | 12px |
| `input.font-size` | `--ds-input-font-size` | 14px | 14px | 14px | 14px | 14px | 14px |
| `input.focus.ring.width` | `--ds-input-focus-ring-width` | 2px | 2px | 2px | 2px | 2px | 2px |
