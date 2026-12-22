// Utilidades puras (rodam no browser e no Node) para tokens no formato DTCG ($value/$type).

export const isToken = (node) => node && typeof node === 'object' && '$value' in node;
export const ALIAS_RE = /^\{([^}]+)\}$/;
export const isAlias = (v) => typeof v === 'string' && ALIAS_RE.test(v);
export const aliasTarget = (v) => (isAlias(v) ? v.match(ALIAS_RE)[1] : null);

/** Achata uma árvore DTCG em lista de tokens com caminho, tipo herdado e arquivo de origem. */
export function flatten(tree, { file = null, prefix = [], inheritedType } = {}) {
  const out = [];
  if (!tree || typeof tree !== 'object') return out;
  const type = tree.$type ?? inheritedType;
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith('$')) continue;
    const path = [...prefix, key];
    if (isToken(node)) {
      out.push({
        name: path.join('.'),
        path,
        value: node.$value,
        type: node.$type ?? type,
        description: node.$description,
        file,
      });
    } else if (node && typeof node === 'object') {
      out.push(...flatten(node, { file, prefix: path, inheritedType: type }));
    }
  }
  return out;
}

/** Resolve aliases ({a.b.c}) recursivamente. Retorna Map name -> token com .resolved e .chain */
export function resolveTokens(list) {
  const byName = new Map();
  for (const t of list) {
    // camadas posteriores sobrescrevem; guardamos o valor anterior para "diff contra o pai"
    const prev = byName.get(t.name);
    byName.set(t.name, { ...t, ...(prev ? { overrides: { value: prev.value, file: prev.file } } : {}) });
  }
  const resolving = new Set();
  const resolve = (t) => {
    if ('resolved' in t) return t.resolved;
    const target = aliasTarget(t.value);
    if (!target) { t.resolved = t.value; t.chain = []; return t.resolved; }
    if (resolving.has(t.name)) { t.error = `Alias circular em ${t.name}`; t.errorCode = 'ALIAS_CIRCULAR'; t.errorParams = { name: t.name }; t.resolved = null; t.chain = []; return null; }
    const ref = byName.get(target);
    if (!ref) { t.error = `Alias quebrado: {${target}}`; t.errorCode = 'ALIAS_BROKEN'; t.errorParams = { target }; t.resolved = null; t.chain = [target]; return null; }
    resolving.add(t.name);
    t.resolved = resolve(ref);
    resolving.delete(t.name);
    t.chain = [target, ...(ref.chain ?? [])];
    if (!t.type) t.type = ref.type;
    return t.resolved;
  };
  for (const t of byName.values()) resolve(t);
  return byName;
}

export const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[\s_.]+/g, '-').toLowerCase();
export const cssVarName = (path, prefix = 'ds') => `--${[prefix, ...path].map(kebab).join('-')}`;

export function toCssDeclarations(resolvedMap, prefix = 'ds') {
  const decl = {};
  for (const t of resolvedMap.values()) {
    if (t.resolved == null) continue;
    decl[cssVarName(t.path, prefix)] = String(t.resolved);
  }
  return decl;
}

export function getIn(obj, path) { return path.reduce((o, k) => (o == null ? o : o[k]), obj); }

/** Define $value de um token (cria grupos se preciso). Retorna novo objeto (imutável). */
export function setTokenValue(tree, path, value, extra = {}) {
  const clone = structuredClone(tree ?? {});
  let node = clone;
  for (const k of path.slice(0, -1)) { node[k] ??= {}; node = node[k]; }
  const last = path.at(-1);
  node[last] = { ...(isToken(node[last]) ? node[last] : {}), $value: value, ...extra };
  return clone;
}

export function deleteToken(tree, path) {
  const clone = structuredClone(tree ?? {});
  const parent = getIn(clone, path.slice(0, -1));
  if (parent) delete parent[path.at(-1)];
  return clone;
}

// ---------- Cor / contraste (WCAG 2.2) ----------
export function parseColor(input) {
  if (typeof input !== 'string') return null;
  let h = input.trim();
  if (!h.startsWith('#')) return null;
  h = h.slice(1);
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
  if (h.length !== 6 && h.length !== 8) return null;
  const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
}
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luminance = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrastRatio(fg, bg) {
  const a = parseColor(fg), b = parseColor(bg);
  if (!a || !b) return null;
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}
export function wcagLevel(ratio, { large = false } = {}) {
  if (ratio == null) return '—';
  if (ratio >= (large ? 4.5 : 7)) return 'AAA';
  if (ratio >= (large ? 3 : 4.5)) return 'AA';
  if (ratio >= 3) return 'AA large';
  return 'Falha';
}

/** Remove grupos que ficaram vazios depois de apagar tokens. */
export function pruneEmpty(node) {
  if (!node || typeof node !== 'object' || isToken(node)) return node;
  for (const k of Object.keys(node)) {
    if (k.startsWith('$')) continue;
    pruneEmpty(node[k]);
    const c = node[k];
    if (c && typeof c === 'object' && !isToken(c) && Object.keys(c).every((x) => x.startsWith('$'))) delete node[k];
  }
  return node;
}
