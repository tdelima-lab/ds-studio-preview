// Coleção do Figma → camada do repositório: decide em que arquivo ou pasta cada modo da coleção é gravado.
import { dsError } from '../../../packages/core/src/errors.js';

const slugFile = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'colecao';

// Pasta com um arquivo por grupo: color.json, spacing.json (primitivos); button.json, card.json (componentes).
const PER_GROUP = ['primitives', 'components'];

/** @returns {Record<string, string>} modo do Figma → arquivo ou pasta (com "/" no fim) */
export function collectionModes(cfg, col, layer) {
  const L = cfg.layers;
  if (layer === 'semantic') {
    const extra = col.modes.filter((m) => !cfg.themes.modes.includes(m));
    if (extra.length) throw dsError('FIGMA_MAP_MODES', { modes: extra.join(', '), theme: cfg.themes.modes.join(', ') }, { status: 400, message: 'Modos da coleção não batem com os modos dos temas' });
    return Object.fromEntries(col.modes.map((m) => [m, L.semantic.replace('{mode}', m)]));
  }
  if (col.modes.length > 1) throw dsError('FIGMA_MAP_SINGLE_MODE', { n: col.modes.length }, { status: 400, message: 'Esta camada aceita só coleções de um modo' });
  const mode = col.modes[0];
  if (layer === 'other') return { [mode]: `${cfg.tokensDir ?? 'tokens'}/other/${slugFile(col.name)}.json` };
  const dir = [...PER_GROUP, 'foundation'].includes(layer) ? L[layer] : null;
  if (!dir) throw dsError('FIGMA_MAP_LAYER', { layer: String(layer) }, { status: 400, message: 'Camada inválida' });
  if (!dir.endsWith('/') || PER_GROUP.includes(layer)) return { [mode]: dir };
  return { [mode]: `${dir}${slugFile(col.name)}.json` };
}
