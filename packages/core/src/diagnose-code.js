// Diagnóstico do código local (CSS/SCSS) — só leitura.
// Lê com postcss + postcss-scss, SEM compilar o Sass: valores calculados por funções e mixins
// não são avaliados, e a sintaxe indentada (.sass) não é lida. Por isso o relatório sempre traz
// a cobertura: o que foi lido, o que não foi e por quê — um projeto mal lido nunca sai "limpo".
//
// Contrato de saída: achados com `code` + `params` (a interface traduz) e `suggestion` quando
// o DS Studio propõe algo. Nada é aplicado aqui.
import fs from 'node:fs/promises';
import path from 'node:path';
import postcss from 'postcss';
import scss from 'postcss-scss';
import { parseAnyColor, toHex, deltaE2000 } from './color.js';

export const DIAGNOSE_DEFAULTS = {
  gridBase: 4,
  deltaE: 2,
  repeatMin: 3,
  hairline: 2, // px: bordas de 1–2px não contam como fora do grid
  remBase: 16,
  maxFiles: 5000,
  maxBytes: 1_000_000,
};
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.angular', '.next', '.cache', 'out', 'storybook-static', 'tmp', 'vendor']);
const READ_EXT = ['.css', '.scss'];
// Estilos embutidos: Web Components (static styles = css`…` ou /* css */ `…`), Lit, Angular (styles: [`…`]),
// e <style> em .html/.vue/.svelte. Só conta como arquivo de estilo se tiver um bloco desses.
const EMBED_EXT = ['.js', '.mjs', '.ts', '.jsx', '.tsx', '.html', '.vue', '.svelte'];
const SKIP_EXT = { '.sass': 'SASS_INDENTED', '.less': 'LESS_UNSUPPORTED', '.styl': 'STYLUS_UNSUPPORTED' };

const CATEGORY = [
  ['color', /^(color|background(-color)?|border(-(top|right|bottom|left|block|inline)(-start|-end)?)?(-color)?|outline(-color)?|fill|stroke|caret-color|accent-color|text-decoration-color|column-rule(-color)?|box-shadow|text-shadow)$/],
  ['radius', /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/],
  ['spacing', /^(margin|padding)(-(top|right|bottom|left|block|inline)(-start|-end)?)?$|^(gap|row-gap|column-gap|inset|top|right|bottom|left)$/],
  ['typography', /^(font-size|line-height|letter-spacing|font-weight|font-family)$/],
  // tamanho: só entra na checagem de grid (largura fixa solta é comum demais para virar achado de token)
  ['size', /^(min-|max-)?(width|height)$|^(block|inline)-size$/],
];
const categoryOf = (prop) => CATEGORY.find(([, re]) => re.test(prop))?.[0] ?? null;

const COLOR_RE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\([^)]*\)/gi;
const LEN_RE = /(?<![\w$#.-])(-?\d*\.?\d+)(px|rem)\b/gi;
const FN_RE = /__interp__|\b(darken|lighten|mix|tint|shade|saturate|desaturate|adjust-hue|transparentize|opacify|fade-in|fade-out|rgba?\(\s*\$|color\.(adjust|scale|change|mix)|math\.\w+|percentage|map-get|map\.get)\b/i;
const usesToken = (v) => /var\(\s*--|\$[\w-]+|@[\w-]+/.test(v);

async function walk(dir, opts, out = { files: [], skipped: [], embedCandidates: [] }) {
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (out.files.length >= opts.maxFiles) break;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!IGNORE_DIRS.has(e.name) && !e.name.startsWith('.')) await walk(p, opts, out); continue; }
    const ext = path.extname(e.name).toLowerCase();
    if (READ_EXT.includes(ext)) out.files.push(p);
    else if (EMBED_EXT.includes(ext) && !/\.(d|spec|test)\.[jt]sx?$/.test(e.name)) out.embedCandidates.push(p);
    else if (SKIP_EXT[ext]) out.skipped.push({ file: p, code: SKIP_EXT[ext] });
  }
  return out;
}

/**
 * Blocos de CSS dentro de JS/TS/HTML. Interpolações ${…} viram um marcador que conta como
 * valor calculado (não avaliado), nunca como valor solto.
 */
export function extractEmbedded(text, ext) {
  const blocks = [];
  const lineAt = (i) => text.slice(0, i).split('\n').length - 1;
  const push = (css, start) => { if (/[:{]/.test(css)) blocks.push({ css: css.replace(/\$\{[^}]*\}/g, '__interp__'), offset: lineAt(start) }); };
  if (['.html', '.vue', '.svelte'].includes(ext)) {
    for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) push(m[1], m.index + m[0].indexOf('>') + 1);
    return blocks;
  }
  // css`…`  |  /* css */ `…`  |  styles: [`…`, `…`]  |  styles = `…`  |  styles: `…`
  for (const m of text.matchAll(/(?:\bcss|\/\*\s*css\s*\*\/)\s*`((?:[^`\\]|\\.)*)`/g)) push(m[1], m.index + m[0].indexOf('`') + 1);
  for (const m of text.matchAll(/\bstyles\s*[:=]\s*\[?\s*((?:`(?:[^`\\]|\\.)*`\s*,?\s*)+)/g)) {
    for (const t of m[1].matchAll(/`((?:[^`\\]|\\.)*)`/g)) {
      const start = m.index + m[0].indexOf(m[1]) + t.index + 1;
      if (!blocks.some((b) => b.offset === lineAt(start))) push(t[1], start);
    }
  }
  return blocks;
}

/** Valor em px (rem convertido pela base); null se não for px/rem. */
const toPx = (n, unit, remBase) => (unit.toLowerCase() === 'rem' ? Number(n) * remBase : Number(n));

/**
 * Diagnostica uma pasta de estilos.
 * @returns relatório { summary, coverage, structure, findings[] }
 */
export async function diagnoseCode(root, options = {}) {
  const opts = { ...DIAGNOSE_DEFAULTS, ...options };
  const abs = path.resolve(root);
  const stat = await fs.stat(abs).catch(() => null);
  if (!stat?.isDirectory()) throw Object.assign(new Error(`Pasta não encontrada: ${root}`), { code: 'DIAG_PATH_NOT_FOUND', params: { path: root } });
  const rel = (f) => path.relative(abs, f).split(path.sep).join('/');

  const { files, skipped, embedCandidates } = await walk(abs, opts);
  const coverage = { files: files.length + skipped.length, read: 0, unread: [], declarations: 0, tokenized: 0, hardcoded: 0, computed: 0 };
  for (const s of skipped) coverage.unread.push({ file: rel(s.file), code: s.code });
  if (files.length >= opts.maxFiles) coverage.truncated = opts.maxFiles;

  const defs = []; // { name, kind: scss|css|map, value, file, line }
  const uses = new Map(); // nome → contagem
  const literals = []; // { category, prop, value, px?, color?, file, line }

  // Fontes: arquivos de estilo inteiros + blocos de estilo embutidos em JS/TS/HTML
  const sources = files.map((f) => ({ f }));
  coverage.embedded = 0;
  for (const f of embedCandidates) {
    if (files.length + coverage.embedded >= opts.maxFiles) break;
    const st = await fs.stat(f).catch(() => null);
    if (!st || st.size > opts.maxBytes) continue;
    const blocks = extractEmbedded(await fs.readFile(f, 'utf8'), path.extname(f).toLowerCase());
    if (!blocks.length) continue;
    coverage.embedded++; coverage.files++;
    sources.push({ f, blocks });
  }

  for (const { f, blocks } of sources) {
    const st = await fs.stat(f);
    if (!blocks && st.size > opts.maxBytes) { coverage.unread.push({ file: rel(f), code: 'FILE_TOO_LARGE', params: { kb: Math.round(st.size / 1024) } }); continue; }
    const parts = blocks ?? [{ css: await fs.readFile(f, 'utf8'), offset: 0 }];
    const roots = [];
    let failed = null;
    for (const b of parts) {
      try { roots.push({ node: scss.parse(b.css, { from: f }), offset: b.offset }); }
      catch (e) { failed = { line: (e.line ?? 0) + b.offset || '?', detail: e.reason ?? e.message }; break; }
    }
    if (failed) { coverage.unread.push({ file: rel(f), code: 'PARSE_ERROR', params: failed }); continue; }
    coverage.read++;
    const file = rel(f);
    for (const { node: rootNode, offset } of roots) rootNode.walkDecls((d) => {
      const line = d.source?.start?.line != null ? d.source.start.line + offset : undefined;
      const value = String(d.value ?? '');
      for (const m of value.matchAll(/var\(\s*(--[\w-]+)|(\$[\w-]+)/g)) { const n = m[1] ?? m[2]; uses.set(n, (uses.get(n) ?? 0) + 1); }
      // definições
      if (d.prop.startsWith('$') || d.prop.startsWith('--')) {
        const kind = d.prop.startsWith('$') ? (value.trim().startsWith('(') ? 'map' : 'scss') : 'css';
        defs.push({ name: d.prop, kind, value: value.replace(/\s*!default\s*$/, '').trim(), file, line, scope: d.parent?.selector ?? d.parent?.params ?? ':root' });
        if (kind === 'map') for (const m of value.matchAll(/([\w-]+)\s*:\s*([^,()]+)/g)) defs.push({ name: `${d.prop}.${m[1]}`, kind: 'map-entry', value: m[2].trim(), file, line });
        return;
      }
      const category = categoryOf(d.prop.toLowerCase());
      if (!category) return;
      if (category === 'size') { // só checagem de grid, fora das contas de cobertura de tokens
        if (!usesToken(value) && !FN_RE.test(value)) for (const m of value.matchAll(LEN_RE)) literals.push({ category, prop: d.prop, value: `${m[1]}${m[2]}`, px: toPx(m[1], m[2], opts.remBase), file, line });
        return;
      }
      coverage.declarations++;
      if (FN_RE.test(value)) { coverage.computed++; return; }
      const colors = category === 'color' ? [...value.matchAll(COLOR_RE)].map((m) => m[0]) : [];
      const lens = category !== 'color' && d.prop !== 'font-weight' ? [...value.matchAll(LEN_RE)] : [];
      const hasLiteral = colors.length || lens.length || (d.prop === 'font-weight' && /^\d{3}$/.test(value.trim()));
      if (!hasLiteral) { if (usesToken(value)) coverage.tokenized++; return; }
      if (usesToken(value) && !colors.length && !lens.length) { coverage.tokenized++; return; }
      coverage.hardcoded++;
      for (const c of colors) { const p = parseAnyColor(c); if (p) literals.push({ category, prop: d.prop, value: toHex(p), raw: c, color: p, file, line }); }
      for (const m of lens) literals.push({ category, prop: d.prop, value: `${m[1]}${m[2]}`, px: toPx(m[1], m[2], opts.remBase), file, line });
      if (d.prop === 'font-weight' && /^\d{3}$/.test(value.trim())) literals.push({ category, prop: d.prop, value: value.trim(), file, line });
    });
  }

  const findings = [];
  const at = (x) => ({ file: x.file, line: x.line });

  // 1. valores soltos por categoria (agrupados por valor)
  const byValue = new Map();
  for (const l of literals) { const k = `${l.category}|${l.value}`; (byValue.get(k) ?? byValue.set(k, []).get(k)).push(l); }
  const defsByValue = new Map();
  for (const d of defs) {
    const c = parseAnyColor(d.value);
    const key = c ? toHex(c) : d.value;
    (defsByValue.get(key) ?? defsByValue.set(key, []).get(key)).push(d);
  }
  for (const [k, list] of byValue) {
    const [category, value] = k.split('|');
    if (category === 'size') continue;
    const match = defsByValue.get(value)?.find((d) => d.kind !== 'map');
    findings.push({
      code: 'hardcoded', category, severity: 'warning',
      params: { value, n: list.length, category },
      locations: list.slice(0, 50).map(at), count: list.length,
      ...(match ? { suggestion: { code: 'useExisting', params: { name: match.name, value } } }
        : list.length >= opts.repeatMin ? { suggestion: { code: 'createToken', params: { value, n: list.length } } } : {}),
    });
  }

  // 2. medidas fora da base do grid (espaço, raio, tamanho de fonte) — sem base definida/identificada, não há achado de grid
  for (const [k, list] of opts.gridBase ? byValue : []) {
    const [category, value] = k.split('|');
    if (!['spacing', 'radius', 'size'].includes(category) || list[0].px == null) continue;
    const px = Math.abs(list[0].px);
    if (px <= opts.hairline || px % opts.gridBase === 0 || category === 'radius' && px >= 999) continue;
    const near = Math.max(opts.gridBase, Math.round(px / opts.gridBase) * opts.gridBase);
    findings.push({ code: 'offGrid', category, severity: 'warning', params: { value, px, base: opts.gridBase }, locations: list.slice(0, 50).map(at), count: list.length,
      suggestion: { code: 'snapToGrid', params: { value, near: `${near}px` } } });
  }

  // 3. cores próximas (ΔE2000 < limite) — entre valores soltos e definições
  const palette = new Map(); // hex → { hex, color, uses, names }
  for (const l of literals) if (l.color) { const p = palette.get(l.value) ?? { hex: l.value, color: l.color, uses: 0, names: [] }; p.uses++; palette.set(l.value, p); }
  for (const d of defs) { const c = parseAnyColor(d.value); if (!c) continue; const hex = toHex(c); const p = palette.get(hex) ?? { hex, color: c, uses: 0, names: [] }; p.names.push(d.name); palette.set(hex, p); }
  const colors = [...palette.values()];
  const seen = new Set();
  for (let i = 0; i < colors.length; i++) {
    if (seen.has(i)) continue;
    const group = [colors[i]];
    for (let j = i + 1; j < colors.length; j++) {
      if (seen.has(j)) continue;
      if (colors[i].color.a !== colors[j].color.a) continue;
      if (deltaE2000(colors[i].color, colors[j].color) < opts.deltaE) { group.push(colors[j]); seen.add(j); }
    }
    if (group.length < 2) continue;
    const keep = [...group].sort((a, b) => b.names.length - a.names.length || b.uses - a.uses)[0];
    findings.push({ code: 'nearColors', category: 'color', severity: 'warning',
      params: { n: group.length, values: group.map((g) => g.hex).join(', ') },
      items: group.map((g) => ({ hex: g.hex, uses: g.uses, names: g.names.slice(0, 5), de: Math.round(deltaE2000(keep.color, g.color) * 100) / 100 })),
      count: group.length, suggestion: { code: 'unifyColor', params: { value: keep.hex } } });
  }

  const layerOf = (n) => {
    const s = n.replace(/^(\$|--)/, '').toLowerCase();
    if (/(button|btn|input|card|modal|chip|badge|tab|table|toast|tooltip|menu|select|checkbox|radio|switch|avatar|alert)/.test(s)) return 'components';
    if (/(primary|secondary|surface|background|bg|text|on-|border|success|warning|danger|error|info|accent|focus|disabled|muted|inverse)/.test(s)) return 'semantic';
    if (/(\d{2,3}$|-(50|100|200|300|400|500|600|700|800|900)\b)|^(blue|red|green|gray|grey|neutral|yellow|orange|purple|violet|amber|teal|pink|cyan)/.test(s)) return 'primitives';
    if (/(space|spacing|gap|radius|font|size|line|weight|shadow|z-|breakpoint|duration|ease)/.test(s)) return 'foundation';
    return 'unknown';
  };
  // 4. variáveis: nunca usadas, definidas em mais de um lugar, nomes diferentes com o mesmo valor
  const byName = new Map();
  for (const d of defs) if (d.kind !== 'map-entry') (byName.get(d.name) ?? byName.set(d.name, []).get(d.name)).push(d);
  for (const [name, list] of byName) {
    if (!uses.has(name)) findings.push({ code: 'unusedVar', category: 'variable', severity: 'info', params: { name }, locations: list.map(at), count: 1 });
    // custom property redefinida em outro seletor é o padrão de tema/variante (:host([variant]) { --_bg: … }), não problema.
    // Só conta como redefinição: variável SCSS (global) ou custom property no MESMO seletor com valores diferentes.
    const sameScope = list[0].kind === 'css' ? list.filter((d) => d.scope === list[0].scope) : list;
    const values = new Set(sameScope.map((d) => d.value));
    if (sameScope.length > 1 && values.size > 1) findings.push({ code: 'redefinedVar', category: 'variable', severity: 'warning', params: { name, n: sameScope.length }, items: sameScope.map((d) => ({ value: d.value, ...at(d) })), locations: sameScope.map(at), count: sameScope.length });
  }
  for (const [value, list] of defsByValue) {
    const names = [...new Set(list.filter((d) => d.kind !== 'map').map((d) => d.name))];
    if (names.length < 2 || /^(0|none|inherit|auto|transparent|1)$/.test(value)) continue;
    // primitivo + semântico com o mesmo valor = cópia de valor: o certo é o semântico apontar para o primitivo
    const prim = names.find((n) => layerOf(n) === 'primitives');
    const sem = names.find((n) => ['semantic', 'components'].includes(layerOf(n)));
    findings.push({ code: 'sameValueVars', category: 'variable', severity: 'info', params: { value, names: names.join(', ') }, locations: list.map(at), count: names.length,
      suggestion: prim && sem ? { code: 'aliasTo', params: { name: sem, target: prim } } : { code: 'pickOneName', params: { names: names.join(', ') } } });
  }

  // 5. estrutura existente → camadas inferidas
  const prefixes = new Map();
  for (const name of byName.keys()) { const p = name.replace(/^(\$|--)/, '').split(/[-_.]/)[0]; prefixes.set(p, (prefixes.get(p) ?? 0) + 1); }
  const layers = { primitives: 0, foundation: 0, semantic: 0, components: 0, unknown: 0 };
  for (const name of byName.keys()) layers[layerOf(name)]++;
  const structure = {
    scssVars: defs.filter((d) => d.kind === 'scss').length,
    cssVars: defs.filter((d) => d.kind === 'css').length,
    maps: defs.filter((d) => d.kind === 'map').length,
    prefixes: [...prefixes].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([prefix, n]) => ({ prefix, n })),
    layers,
  };

  const order = { hardcoded: 0, offGrid: 1, nearColors: 2, redefinedVar: 3, sameValueVars: 4, unusedVar: 5 };
  findings.sort((a, b) => order[a.code] - order[b.code] || b.count - a.count);
  findings.forEach((f, i) => { f.id = `code-${i + 1}`; });

  const counts = Object.fromEntries(Object.keys(order).map((k) => [k, findings.filter((f) => f.code === k).length]));
  const considered = coverage.tokenized + coverage.hardcoded;
  return {
    kind: 'code',
    root: abs,
    options: { gridBase: opts.gridBase, deltaE: opts.deltaE, repeatMin: opts.repeatMin },
    summary: {
      ...counts,
      suggestions: findings.filter((f) => f.suggestion).length,
      tokenizedPct: considered ? Math.round((coverage.tokenized / considered) * 100) : null,
      readPct: coverage.files ? Math.round((coverage.read / coverage.files) * 100) : null,
    },
    coverage,
    structure,
    findings,
  };
}
