// Monta a "ficha" de um componente para um tema: variante × estado × parte da anatomia,
// com token, valor resolvido e contraste. Usado pela tela de documentação e pelo gerador de Markdown.
import { contrastRatio, wcagLevel, cssVarName } from './tokens.js';

const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);

export function variantCombos(meta) {
  const dims = Object.entries(meta.dimensions ?? {});
  if (!dims.length) return [{}];
  return dims.reduce((acc, [k, values]) => acc.flatMap((c) => values.map((v) => ({ ...c, [k]: v }))), [{}]);
}

export function componentSpec(meta, themeMap, prefix = 'ds') {
  const combos = variantCombos(meta);
  return combos.map((combo) => ({
    combo,
    states: meta.states.map((state) => {
      const rows = [];
      for (const [part, def] of Object.entries(meta.anatomy)) {
        const tpl = def.byState?.[state.id] ?? def.all;
        if (!tpl) continue;
        const name = fill(tpl, combo);
        const t = themeMap.get(name);
        rows.push({ part, property: def.property, token: name, cssVar: cssVarName(name.split('.'), prefix), value: t?.value, resolved: t?.resolved ?? null, chain: t?.chain ?? [], missing: !t });
      }
      for (const [part, def] of Object.entries(meta.anatomy)) {
        if (!def.contrastWith) continue;
        const fg = rows.find((r) => r.part === part);
        const bg = rows.find((r) => r.part === def.contrastWith);
        if (!fg || !bg) continue;
        const ratio = contrastRatio(fg.resolved, bg.resolved);
        const min = def.contrastMin ?? 4.5;
        fg.contrast = { against: bg.token, ratio, level: wcagLevel(ratio), min, pass: state.id === 'disabled' ? true : ratio != null && ratio >= min, exempt: state.id === 'disabled' };
      }
      return { ...state, rows };
    }),
  }));
}
