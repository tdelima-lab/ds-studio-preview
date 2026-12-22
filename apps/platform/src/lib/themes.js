// Marcas podem ser nomes ("acme") ou temas derivados ({ id, extends, label }).
export const normalizeBrands = (config) => (config?.themes?.brands ?? []).map((b) => (typeof b === 'string' ? { id: b } : b));
export const brandIds = (config) => normalizeBrands(config).map((b) => b.id);

/** Opções do seletor em ordem de árvore: raiz, depois os derivados indentados. */
export function brandOptions(config, t = (k) => k) {
  const list = normalizeBrands(config);
  const out = [];
  const walk = (parent, depth) => list.filter((b) => (b.extends ?? null) === parent).forEach((b) => {
    out.push({ value: b.id, label: `${depth ? `${'  '.repeat(depth - 1)}↳ ` : ''}${b.label ?? b.id}` });
    walk(b.id, depth + 1);
  });
  walk(null, 0);
  // derivados com pai inexistente (erro de config) ainda aparecem no fim
  list.forEach((b) => { if (!out.some((o) => o.value === b.id)) out.push({ value: b.id, label: `${b.label ?? b.id} (${t('themes.invalidParent')})` }); });
  return out;
}
