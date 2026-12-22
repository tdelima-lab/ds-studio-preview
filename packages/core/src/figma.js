// Mapeamento Figma Variables ⇄ tokens DTCG.
// O formato de troca (payload) é neutro e é o mesmo que o plugin lê/escreve:
// { collections: [{ name, modes: [nome], variables: [{ name: 'color/blue/500', type: 'COLOR'|'FLOAT'|'STRING',
//   tokenType, description, scopes, codeSyntax, valuesByMode: { [modo]: { value } | { alias: 'color/blue/500' } } }] }] }
import { flatten, aliasTarget, setTokenValue, deleteToken, isToken, cssVarName, parseColor } from './tokens.js';

const FIGMA_TYPE = { color: 'COLOR', dimension: 'FLOAT', number: 'FLOAT', fontWeight: 'FLOAT', fontFamily: 'STRING', string: 'STRING' };

export const toFigmaName = (dotted) => dotted.split('.').join('/');
export const fromFigmaName = (slashed) => slashed.split('/').map((s) => s.trim()).join('.');

export function hexToRgba(hex) {
  const c = parseColor(hex);
  return c ? { r: c.r, g: c.g, b: c.b, a: c.a } : null;
}
export function rgbaToHex({ r, g, b, a = 1 }) {
  const h = (n) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${h(r)}${h(g)}${h(b)}${a < 1 ? h(a) : ''}`;
}

function scopesFor(name, tokenType) {
  const n = name.toLowerCase();
  if (tokenType === 'color') {
    if (/(^|\.)text|placeholder|label\.color/.test(n)) return ['TEXT_FILL'];
    if (/border|ring/.test(n)) return ['STROKE_COLOR'];
    if (/background|bg|surface|action|feedback/.test(n)) return ['FRAME_FILL', 'SHAPE_FILL'];
    return ['ALL_SCOPES'];
  }
  if (tokenType === 'fontWeight') return ['FONT_WEIGHT'];
  if (tokenType === 'fontFamily') return ['FONT_FAMILY'];
  if (tokenType === 'number' && /line-height/.test(n)) return ['LINE_HEIGHT'];
  if (tokenType === 'dimension') {
    if (/radius|shape/.test(n)) return ['CORNER_RADIUS'];
    if (/font-size|size\.(xs|sm|md|lg|xl|2xl)$/.test(n) && n.startsWith('font')) return ['FONT_SIZE'];
    if (/font-size/.test(n)) return ['FONT_SIZE'];
    if (/width/.test(n) && /border|ring/.test(n)) return ['STROKE_FLOAT'];
    if (/height/.test(n)) return ['WIDTH_HEIGHT'];
    return ['GAP', 'WIDTH_HEIGHT'];
  }
  return ['ALL_SCOPES'];
}

function toFigmaValue(value, tokenType) {
  const target = aliasTarget(value);
  if (target) return { alias: toFigmaName(target) };
  if (tokenType === 'color') return { value: hexToRgba(value) };
  if (tokenType === 'dimension') return { value: parseFloat(value) };
  if (tokenType === 'fontWeight' || tokenType === 'number') return { value: Number(value) };
  return { value: String(value) };
}

function filesForSpec(spec, fileNames) {
  return spec.endsWith('/') ? fileNames.filter((f) => f.startsWith(spec) && f.endsWith('.json')).sort() : fileNames.includes(spec) ? [spec] : [];
}
function fileForToken(spec, path) {
  return spec.endsWith('/') ? `${spec}${path[0]}.json` : spec;
}

/** Tokens → payload para o plugin criar/atualizar as Variables no Figma. */
export function tokensToFigma(config, files) {
  const names = Object.keys(files);
  const collections = config.figma.collections.map((col) => {
    const modes = Object.keys(col.modes);
    const vars = new Map();
    for (const mode of modes) {
      for (const f of filesForSpec(col.modes[mode], names)) {
        for (const t of flatten(files[f], { file: f })) {
          const fname = toFigmaName(t.name);
          if (!vars.has(fname)) {
            vars.set(fname, {
              name: fname,
              type: FIGMA_TYPE[t.type] ?? 'STRING',
              tokenType: t.type,
              description: t.description ?? '',
              scopes: scopesFor(t.name, t.type),
              codeSyntax: { WEB: `var(${cssVarName(t.path, config.prefix)})` },
              valuesByMode: {},
            });
          }
          vars.get(fname).valuesByMode[mode] = toFigmaValue(t.value, t.type);
        }
      }
    }
    return { name: col.name, modes, variables: [...vars.values()] };
  });
  return { version: 1, generatedAt: new Date().toISOString(), collections };
}

function inferType(name, figmaType) {
  if (figmaType === 'COLOR') return 'color';
  if (figmaType === 'STRING') return /family/.test(name) ? 'fontFamily' : 'string';
  if (/weight/.test(name)) return 'fontWeight';
  if (/line-height|opacity|ratio/.test(name)) return 'number';
  return 'dimension';
}

function fromFigmaValue(v, tokenType) {
  if (v.alias) return `{${fromFigmaName(v.alias)}}`;
  const val = v.value;
  if (tokenType === 'color') return rgbaToHex(val);
  if (tokenType === 'dimension') return `${Math.round(Number(val) * 1000) / 1000}px`;
  if (tokenType === 'fontWeight' || tokenType === 'number') return Math.round(Number(val) * 1000) / 1000;
  return String(val);
}

function prune(node) {
  if (!node || typeof node !== 'object' || isToken(node)) return node;
  for (const k of Object.keys(node)) {
    if (k.startsWith('$')) continue;
    prune(node[k]);
    const child = node[k];
    if (child && typeof child === 'object' && !isToken(child) && Object.keys(child).every((x) => x.startsWith('$'))) delete node[k];
  }
  return node;
}

/**
 * Payload do Figma → novos arquivos de tokens.
 * Preserva a estrutura existente ($type herdado, descrições de grupo) para que o diff do PR seja limpo.
 */
export function figmaToTokens(config, files, payload, { keepRemoved = false } = {}) {
  const names = Object.keys(files);
  const next = structuredClone(files);
  const warnings = [];
  const known = new Map(names.flatMap((f) => flatten(files[f], { file: f }).map((t) => [`${f}::${t.name}`, t])));
  // Remoção só no fim, sobre o que TODAS as coleções/modos escreveram: duas coleções podem mapear o mesmo arquivo
  // (ex.: spacing e shape → fundação). Remover por coleção apagava o que a outra acabou de escrever.
  const seen = new Set();
  const covered = new Set();
  const unmapped = [];
  // De onde veio cada token (coleção e modo do Figma): a revisão agrupa por aqui.
  const origin = {};
  const fileOrigin = {};

  for (const col of payload.collections ?? []) {
    const cfg = config.figma.collections.find((c) => c.name === col.name);
    // Coleção que a pessoa escolheu ignorar (figma.ignore): lida, mas fora dos tokens, sem aviso.
    if (!cfg && (config.figma.ignore ?? []).includes(col.name)) continue;
    if (!cfg) {
      // Não mapeada: volta como pendência, com o que tem dentro, para a pessoa decidir (mapear ou ignorar).
      const types = {};
      for (const v of col.variables) types[v.type] = (types[v.type] ?? 0) + 1;
      unmapped.push({ name: col.name, modes: col.modes, variables: col.variables.length, types, sample: col.variables.slice(0, 3).map((v) => v.name), names: col.variables.slice(0, 200).map((v) => v.name) });
      warnings.push({ code: 'figma-collection-unmapped', params: { collection: col.name }, message: `Coleção "${col.name}" não mapeada em dsp.config.json — ignorada.` });
      continue;
    }
    for (const mode of col.modes) {
      const spec = cfg.modes[mode];
      if (!spec) { warnings.push({ code: 'figma-mode-unmapped', params: { collection: col.name, mode }, message: `Modo "${mode}" da coleção "${col.name}" não mapeado — ignorado.` }); continue; }
      for (const f of filesForSpec(spec, names)) { covered.add(f); fileOrigin[f] = fileOrigin[f] ?? { collection: col.name, mode }; }
      for (const v of col.variables) {
        const val = v.valuesByMode?.[mode];
        if (!val) continue;
        const dotted = fromFigmaName(v.name);
        const path = dotted.split('.');
        const file = fileForToken(spec, path);
        const existing = known.get(`${file}::${dotted}`);
        const tokenType = v.tokenType || existing?.type || inferType(dotted, v.type);
        const value = fromFigmaValue(val, tokenType);
        const extra = {};
        if (!existing) extra.$type = tokenType;
        if (v.description && v.description !== (existing?.description ?? '')) extra.$description = v.description;
        next[file] = setTokenValue(next[file] ?? {}, path, value, extra);
        seen.add(`${file}::${dotted}`);
        origin[`${file}::${dotted}`] = { collection: col.name, mode, variable: v.name };
      }
    }
  }
  if (!keepRemoved) {
    for (const f of covered) {
      for (const t of flatten(files[f], { file: f })) {
        if (!seen.has(`${f}::${t.name}`)) next[f] = deleteToken(next[f], t.path);
      }
      next[f] = prune(next[f]);
    }
  }
  return { files: next, warnings, unmapped, origin, fileOrigin };
}
