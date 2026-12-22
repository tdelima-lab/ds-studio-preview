import { flatten, resolveTokens } from './tokens.js';

// ---------------------------------------------------------------------------
// Temas = marca × modo. Uma marca pode DERIVAR de outra (`extends`): herda tudo
// e guarda só o que sobrescreve. Formatos aceitos em config.themes.brands:
//   "acme"                                   → tema raiz
//   { "id": "acme-black", "extends": "acme" } → tema derivado
// Arquivos de uma marca:
//   layers.brand      tokens/brands/{brand}.json         camada de marca (sem modo)
//   layers.brandMode  tokens/brands/{brand}.{mode}.json  overrides de semânticos só neste tema e modo
// ---------------------------------------------------------------------------

const DEFAULT_BRAND_MODE = 'tokens/brands/{brand}.{mode}.json';
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const isValidThemeId = (id) => ID_RE.test(String(id ?? ''));

/** Lista normalizada de marcas: [{ id, extends? , label? }] */
export function normalizeThemes(config) {
  return (config.themes?.brands ?? []).map((b) => (typeof b === 'string' ? { id: b } : { ...b }));
}
export const brandIds = (config) => normalizeThemes(config).map((t) => t.id);

/** Cadeia da raiz até o tema: ['acme', 'acme-black', 'cliente-x']. Erro em ciclo ou pai inexistente. */
export function themeChain(config, id) {
  const byId = new Map(normalizeThemes(config).map((t) => [t.id, t]));
  const chain = [];
  const seen = new Set();
  let cur = id;
  while (cur) {
    if (seen.has(cur)) return { chain: chain.reverse(), error: { code: 'THEME_CYCLE', theme: id, at: cur } };
    seen.add(cur);
    const t = byId.get(cur);
    if (!t) return { chain: chain.reverse(), error: { code: 'THEME_PARENT_UNKNOWN', theme: id, parent: cur } };
    chain.push(cur);
    cur = t.extends;
  }
  return { chain: chain.reverse() };
}

export const brandFile = (config, brand) => config.layers.brand.replace('{brand}', brand);
export const brandModeFile = (config, brand, mode) => (config.layers.brandMode ?? DEFAULT_BRAND_MODE).replace('{brand}', brand).replace('{mode}', mode);
export const parentOf = (config, id) => normalizeThemes(config).find((t) => t.id === id)?.extends;

/** Arquivos que compõem um tema, em ordem de precedência (o último vence). */
export function themeFiles(config, fileNames, brand, mode) {
  const L = config.layers;
  const inDir = (dir) => fileNames.filter((f) => f.startsWith(dir) && f.endsWith('.json')).sort();
  const { chain } = themeChain(config, brand);
  // Fundação antes da marca: a fundação é a base de valores e papéis; a marca vem depois e mapeia (só com alias)
  // o que muda nela. Assim uma marca que sobrescreve um papel da fundação vence, em vez de ser descartada sem aviso.
  return [
    ...inDir(L.primitives),
    ...(L.foundation.endsWith('/') ? inDir(L.foundation) : [L.foundation]), // arquivo único ou pasta
    ...chain.map((b) => brandFile(config, b)),           // marca: raiz → derivado
    L.semantic.replace('{mode}', mode),
    ...chain.map((b) => brandModeFile(config, b, mode)), // semânticos sobrescritos por tema
    ...inDir(L.components),
  ].filter((f, i, all) => fileNames.includes(f) && all.indexOf(f) === i);
}

/** Resolve um tema (marca × modo) a partir de { 'tokens/x.json': json }. */
export function resolveTheme(config, files, brand, mode) {
  const list = themeFiles(config, Object.keys(files), brand, mode).flatMap((f) => flatten(files[f], { file: f }));
  return resolveTokens(list);
}

/** Arquivos próprios de um tema (onde ficam os overrides dele). */
export function ownFiles(config, brand) {
  return [brandFile(config, brand), ...config.themes.modes.map((m) => brandModeFile(config, brand, m))];
}

/**
 * De onde vem o valor final de um token no tema:
 *  own       → sobrescrito neste tema
 *  inherited → herdado de um tema ancestral (from = id do ancestral)
 *  base      → camada compartilhada (primitivos, fundação, semânticos, componentes)
 */
export function tokenOrigin(config, brand, token) {
  const { chain } = themeChain(config, brand);
  for (const b of [...chain].reverse()) {
    if (ownFiles(config, b).includes(token.file)) return b === brand ? { kind: 'own' } : { kind: 'inherited', from: b };
  }
  return { kind: 'base' };
}

/** Camada a que um arquivo pertence: primitives | brand | foundation | semantic | components | other */
export function layerOf(config, file) {
  const L = config.layers;
  const pat = (tpl, vars) => new RegExp('^' + Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, v), tpl.replace(/\./g, '\\.')) + '$');
  if (file.startsWith(L.primitives)) return 'primitives';
  if (file.startsWith(L.components)) return 'components';
  if (L.foundation.endsWith('/') ? file.startsWith(L.foundation) : file === L.foundation) return 'foundation';
  // override de semânticos por tema conta como semântico (muda o significado de um papel → semver major)
  if (pat(L.brandMode ?? DEFAULT_BRAND_MODE, { brand: '[^/.]+', mode: '[^/.]+' }).test(file)) return 'semantic';
  if (pat(L.brand, { brand: '[^/.]+' }).test(file)) return 'brand';
  if (pat(L.semantic, { mode: '[^/.]+' }).test(file)) return 'semantic';
  return 'other';
}

export function allThemes(config) {
  const { modes } = config.themes;
  return normalizeThemes(config).flatMap((t) => modes.map((mode) => ({ brand: t.id, mode, id: `${t.id}-${mode}`, extends: t.extends })));
}
