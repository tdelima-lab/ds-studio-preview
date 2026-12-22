// Grids do design system: a base do espaçamento (ex.: tudo múltiplo de 4) e o grid de layout (colunas por breakpoint).
// Funções puras: o servidor passa os tokens resolvidos e a última leitura do Figma; nada aqui lê disco.

// Bases testadas. 2 entra só como referência (quase tudo é par); padrão "de verdade" começa em 4.
export const GRID_BASES = [2, 4, 5, 6, 8, 10, 12, 16];
const HAIRLINE = 2; // px: bordas de 1–2px não contam (mesma regra do diagnóstico de código)

// --- quais tokens/variáveis são espaçamento ---
// Pelo nome (qualquer parte do caminho) e, no Figma, também pelo escopo GAP.
const SPACING_RE = /(^|[./_-])(space|spaces|spacing|spacer|gap|gutter|inset|padding|margin|stack|inline)([./_-]|$)/i;
const NOT_SPACING_RE = /(^|[./_-])(radius|radii|rounded|breakpoint|breakpoints|screen|font|line|letter|opacity|z|zindex|duration|border|shadow|blur)([./_-]|$)/i;
const BREAKPOINT_RE = /(^|[./_-])(breakpoint|breakpoints|screen|screens|bp)([./_-]|$)/i;

// "16px", "1rem", 16, { value: 16, unit: 'px' } → px; o resto → null
export function toPx(v, remBase = 16) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v && typeof v === 'object' && typeof v.value === 'number') return v.unit === 'rem' || v.unit === 'em' ? v.value * remBase : v.value;
  const m = /^\s*(-?\d*\.?\d+)\s*(px|rem|em)?\s*$/i.exec(String(v ?? ''));
  if (!m) return null;
  const n = Number(m[1]);
  return /r?em/i.test(m[2] ?? '') ? n * remBase : n;
}

// tokens resolvidos ({ name, resolved, type }) → [{ name, px }]
export function spacingFromTokens(tokens) {
  const out = [];
  for (const t of tokens) {
    if (t.error) continue;
    const isDim = !t.type || ['dimension', 'spacing', 'sizing', 'number'].includes(t.type);
    if (!isDim || !SPACING_RE.test(t.name) || NOT_SPACING_RE.test(t.name)) continue;
    const px = toPx(t.resolved ?? t.value);
    if (px != null) out.push({ name: t.name, px });
  }
  return out;
}

// leitura do Figma ({ collections: [{ name, variables: [{ name, type, scopes, valuesByMode }] }] }) → [{ name, px }]
export function spacingFromFigma(payload) {
  const out = [];
  for (const c of payload?.collections ?? []) {
    for (const v of c.variables ?? []) {
      if (v.type !== 'FLOAT') continue;
      const full = `${c.name}/${v.name}`;
      const scopes = v.scopes ?? [];
      const byScope = scopes.includes('GAP');
      const byName = SPACING_RE.test(full) && !NOT_SPACING_RE.test(full) && (scopes.length === 0 || scopes.includes('ALL_SCOPES') || byScope);
      if (!byScope && !byName) continue;
      for (const m of Object.values(v.valuesByMode ?? {})) {
        const px = typeof m?.value === 'number' ? m.value : null; // alias (VARIABLE_ALIAS) não conta: o valor está no alvo
        if (px != null) out.push({ name: full, px });
      }
    }
  }
  return out;
}

// Breakpoints declarados no DS (tokens ou Figma) → [{ name, px }] em ordem crescente, sem repetidos
export function breakpointsFrom(tokens = [], payload = null) {
  const seen = new Map();
  for (const t of tokens) {
    if (!BREAKPOINT_RE.test(t.name)) continue;
    const px = toPx(t.resolved ?? t.value);
    if (px != null && !seen.has(px)) seen.set(px, { name: t.name.split(/[./]/).pop(), px, source: 'repo' });
  }
  for (const c of payload?.collections ?? []) {
    for (const v of c.variables ?? []) {
      if (v.type !== 'FLOAT' || !BREAKPOINT_RE.test(`${c.name}/${v.name}`)) continue;
      const px = Object.values(v.valuesByMode ?? {}).map((m) => m?.value).find((x) => typeof x === 'number');
      if (px != null && !seen.has(px)) seen.set(px, { name: v.name.split('/').pop(), px, source: 'figma' });
    }
  }
  return [...seen.values()].sort((a, b) => a.px - b.px);
}

// Analisa os valores: qual base cobre todos (padrão) e, se nenhuma cobre, qual sugerir.
// detected: maior base ≥ 4 que cobre 100% dos valores · suggestion: a base ≥ 4 que mais cobre (empate → a maior)
export function analyzeGridBase(items) {
  const values = [...new Set(items.map((i) => Math.abs(i.px)).filter((px) => px > HAIRLINE && px < 999))].sort((a, b) => a - b);
  const total = values.length;
  const candidates = GRID_BASES.map((base) => {
    const off = values.filter((px) => Math.abs(px % base) > 1e-6);
    return { base, match: total - off.length, total, pct: total ? Math.floor(((total - off.length) / total) * 100) : 0, off };
  });
  if (!total) return { total: 0, values, candidates, detected: null, suggestion: null };
  const real = candidates.filter((c) => c.base >= 4);
  const full = real.filter((c) => c.match === total);
  const detected = full.length ? Math.max(...full.map((c) => c.base)) : null;
  const best = [...real].sort((a, b) => b.pct - a.pct || b.base - a.base)[0];
  return { total, values, candidates, detected, suggestion: detected ?? (best.match > 0 ? best.base : null) };
}

// Base que o diagnóstico usa: a aplicada no dsp.config.json; senão a identificada; senão nenhuma (sem achados de grid).
export function effectiveGridBase(setting, analysis) {
  if (Number.isInteger(setting) && setting > 0) return { base: setting, source: 'applied' };
  if (analysis?.detected) return { base: analysis.detected, source: 'detected' };
  return { base: null, source: 'none' };
}

export const validGridBase = (b) => Number.isInteger(b) && b >= 1 && b <= 64;

// --- Grid de layout ---
// Bootstrap 5: 12 colunas, gutter 1.5rem (24px), padding do container = gutter / 2, containers por breakpoint.
export const LAYOUT_PRESETS = {
  bootstrap: {
    preset: 'bootstrap',
    breakpoints: [
      { name: 'xs', min: 0, columns: 12, gutter: 24, margin: 12, container: null },
      { name: 'sm', min: 576, columns: 12, gutter: 24, margin: 12, container: 540 },
      { name: 'md', min: 768, columns: 12, gutter: 24, margin: 12, container: 720 },
      { name: 'lg', min: 992, columns: 12, gutter: 24, margin: 12, container: 960 },
      { name: 'xl', min: 1200, columns: 12, gutter: 24, margin: 12, container: 1140 },
      { name: 'xxl', min: 1400, columns: 12, gutter: 24, margin: 12, container: 1320 },
    ],
  },
};

// Breakpoints do DS com colunas/gutter do Bootstrap como ponto de partida (o time ajusta)
export function layoutFromBreakpoints(bps, base = LAYOUT_PRESETS.bootstrap.breakpoints[0]) {
  if (!bps.length) return null;
  const list = bps[0].px > 0 ? [{ name: 'base', px: 0 }, ...bps] : bps;
  return { preset: 'ds', breakpoints: list.map((b) => ({ name: b.name, min: b.px, columns: base.columns, gutter: base.gutter, margin: base.margin, container: null })) };
}

// Valida o que vai para o dsp.config.json; devolve a lista de problemas (vazia = ok)
export function validateLayoutGrid(layout) {
  const errs = [];
  const bps = layout?.breakpoints;
  if (!Array.isArray(bps) || !bps.length || bps.length > 12) return ['breakpoints'];
  bps.forEach((b, i) => {
    if (!b || typeof b.name !== 'string' || !b.name.trim() || b.name.length > 24) errs.push(`name:${i}`);
    if (!Number.isFinite(b.min) || b.min < 0 || (i > 0 && b.min <= bps[i - 1].min)) errs.push(`min:${i}`);
    if (!Number.isInteger(b.columns) || b.columns < 1 || b.columns > 24) errs.push(`columns:${i}`);
    if (!Number.isFinite(b.gutter) || b.gutter < 0 || b.gutter > 200) errs.push(`gutter:${i}`);
    if (!Number.isFinite(b.margin) || b.margin < 0 || b.margin > 400) errs.push(`margin:${i}`);
    if (b.container != null && (!Number.isFinite(b.container) || b.container < 200 || b.container > 4000)) errs.push(`container:${i}`);
  });
  return errs;
}
