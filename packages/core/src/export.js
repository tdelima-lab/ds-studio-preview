// Exportação dos tokens em dois formatos:
//  - W3C DTCG ($value, $type herdável do grupo, $description) — o formato de origem do DS Studio
//  - Legado do Style Dictionary 3 (value, type em cada token, comment)
// Regra: um formato por pacote. O Style Dictionary 5 lê os dois, mas, misturados no mesmo build,
// trata tudo como legado e descarta os tokens DTCG sem aviso.
import { isToken, flatten, setTokenValue } from './tokens.js';
import { allThemes, themeFiles, resolveTheme, normalizeThemes, layerOf } from './themes.js';

export const EXPORT_FORMATS = {
  dtcg: { label: 'W3C DTCG', keys: { value: '$value', type: '$type', description: '$description' } },
  legacy: { label: 'Legado do Style Dictionary', keys: { value: 'value', type: 'type', description: 'comment' } },
};

/** DTCG → legado: renomeia as chaves e copia o $type herdado do grupo para cada token. */
export function toLegacy(node, inheritedType) {
  if (!node || typeof node !== 'object') return node;
  const type = node.$type ?? inheritedType;
  if (isToken(node)) {
    const out = { value: node.$value };
    if (type) out.type = type;
    if (node.$description) out.comment = node.$description;
    return out;
  }
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith('$')) continue; // $type/$description de grupo não existem no formato legado
    out[k] = toLegacy(v, type);
  }
  return out;
}

/** Normaliza para DTCG: mantém o arquivo como está (já é a origem). */
export const toDtcg = (node) => structuredClone(node);

const convert = (tree, format) => (format === 'legacy' ? toLegacy(tree) : toDtcg(tree));

/** Árvore com os valores finais de um tema (sem aliases), já com $type em cada token. */
export function resolvedTree(config, files, brand, mode) {
  let tree = {};
  for (const t of resolveTheme(config, files, brand, mode).values()) {
    if (t.resolved == null) continue;
    tree = setTokenValue(tree, t.path, t.resolved, { ...(t.type ? { $type: t.type } : {}), ...(t.description ? { $description: t.description } : {}) });
  }
  return tree;
}

/**
 * Monta o pacote de exportação.
 * @param scope 'source'   → arquivos-fonte com aliases e camadas + manifesto dos temas (ordem dos arquivos)
 *              'resolved' → um arquivo por tema (marca × modo) com valores finais
 * @returns [{ path, json }]
 */
export function exportPackage(config, files, { format = 'dtcg', scope = 'source', themes } = {}) {
  if (!EXPORT_FORMATS[format]) throw new Error(`Formato desconhecido: ${format}`);
  const list = allThemes(config).filter((t) => !themes?.length || themes.includes(t.id));
  if (scope === 'resolved') {
    return list.map((t) => ({ path: `themes/${t.id}.json`, json: convert(resolvedTree(config, files, t.brand, t.mode), format) }));
  }
  const names = Object.keys(files).sort();
  const out = names.map((f) => ({ path: f, json: convert(files[f], format) }));
  // Manifesto: qual arquivo entra em qual tema e em que ordem (o último vence). Serve para montar o build em qualquer ferramenta.
  out.push({
    path: 'themes.manifest.json',
    json: {
      format: EXPORT_FORMATS[format].label,
      generatedBy: 'DS Studio',
      note: format === 'legacy' ? 'Formato legado (value/type/comment). Não misture com arquivos DTCG no mesmo build do Style Dictionary.' : 'W3C DTCG ($value/$type/$description).',
      themes: list.map((t) => ({ id: t.id, brand: t.brand, mode: t.mode, extends: t.extends ?? null, files: themeFiles(config, names, t.brand, t.mode) })),
      layers: Object.fromEntries(names.map((f) => [f, layerOf(config, f)])),
    },
  });
  return out;
}

/** Trecho curto do mesmo conteúdo nos dois formatos, para o preview lado a lado. */
export function exportPreview(config, files, { scope = 'source', theme, maxLines = 22 } = {}) {
  const cut = (json) => {
    const lines = JSON.stringify(json, null, 2).split('\n');
    return lines.length > maxLines ? [...lines.slice(0, maxLines), '  …'].join('\n') : lines.join('\n');
  };
  let sample, label;
  if (scope === 'resolved') {
    const t = allThemes(config).find((x) => x.id === theme) ?? allThemes(config)[0];
    const tree = resolvedTree(config, files, t.brand, t.mode);
    sample = { button: tree.button?.primary ? { primary: { background: tree.button.primary.background } } : tree.button };
    label = `themes/${t.id}.json · button.primary.background`;
  } else {
    const f = Object.keys(files).find((x) => x.endsWith('components/button.json')) ?? Object.keys(files)[0];
    const src = files[f];
    const firstGroup = Object.keys(src).find((k) => !k.startsWith('$'));
    const inner = src[firstGroup];
    const sub = Object.keys(inner).find((k) => !k.startsWith('$') && !isToken(inner[k]));
    // mantém o $type do grupo no DTCG para mostrar a herança que o legado precisa achatar
    sample = { [firstGroup]: { [sub]: inner[sub] } };
    label = `${f} · ${firstGroup}.${sub}`;
  }
  return { label, dtcg: cut(toDtcg(sample)), legacy: cut(toLegacy(sample)) };
}
