// Gera <docs>/tokens.md e <docs>/components/*.md no workspace, a partir dos tokens e dos *.meta.json.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, readTokenFiles, readMetas, workspacePaths, assertWorkspace } from '../core/src/node.js';
import { flatten, layerOf, resolveTheme, allThemes, componentSpec, cssVarName } from '../core/src/index.js';

const esc = (v) => String(v ?? '').replace(/\|/g, '\\|');
const LAYER_TITLE = { primitives: 'Primitivos', brand: 'Marca', foundation: 'Fundação (semântico sem modo)', semantic: 'Semânticos (por modo)', components: 'Componentes' };

export async function generateDocs(root = process.cwd()) {
  root = await assertWorkspace(root);
  const config = await loadConfig(root);
  const docsDir = workspacePaths(config).docs;
  const files = await readTokenFiles(root, config.tokensDir);
  const metas = await readMetas(root, config);
  const themes = allThemes(config);
  const maps = Object.fromEntries(themes.map((t) => [t.id, resolveTheme(config, files, t.brand, t.mode)]));
  const written = [];

  // tokens.md
  let md = `# Tokens\n\n> Gerado por \`ds-studio docs\` — não editar à mão.\n\nArquitetura: **primitivos → fundação → marca → semânticos (por modo) → componentes**. Temas: ${themes.map((t) => `\`${t.id}\``).join(', ')}.\n`;
  for (const layer of ['primitives', 'brand', 'foundation', 'semantic', 'components']) {
    const layerFiles = Object.keys(files).filter((f) => layerOf(config, f) === layer).sort();
    if (!layerFiles.length) continue;
    md += `\n## ${LAYER_TITLE[layer]}\n`;
    if (layer === 'semantic' || layer === 'components') {
      const fileSet = layer === 'semantic' ? [layerFiles[0]] : layerFiles;
      for (const f of fileSet) {
        md += `\n### ${layer === 'semantic' ? 'color' : path.basename(f, '.json')}\n\n| Token | CSS | ${themes.map((t) => t.id).join(' | ')} |\n|---|---|${themes.map(() => '---').join('|')}|\n`;
        for (const t of flatten(files[f], { file: f })) md += `| \`${t.name}\` | \`${cssVarName(t.path, config.prefix)}\` | ${themes.map((th) => esc(maps[th.id].get(t.name)?.resolved)).join(' | ')} |\n`;
      }
    } else {
      for (const f of layerFiles) {
        md += `\n### \`${f}\`\n\n| Token | Tipo | Valor |\n|---|---|---|\n`;
        for (const t of flatten(files[f], { file: f })) md += `| \`${t.name}\` | ${t.type} | ${esc(t.value)} |\n`;
      }
    }
  }
  await fs.mkdir(path.join(root, docsDir), { recursive: true });
  await fs.writeFile(path.join(root, docsDir, 'tokens.md'), md);
  written.push(`${docsDir}/tokens.md`);

  // components/*.md
  await fs.mkdir(path.join(root, docsDir, 'components'), { recursive: true });
  const def = config.themes.default;
  for (const meta of metas) {
    let c = `# ${meta.name} \`<${meta.tag}>\`\n\n> Gerado por \`ds-studio docs\`. Status: **${meta.status}**.\n\n${meta.description}\n\n\`\`\`html\n${meta.example}\n\`\`\`\n\n## Propriedades\n\n| Prop | Tipo | Valores | Padrão |\n|---|---|---|---|\n`;
    for (const p of meta.props) c += `| \`${p.name}\` | ${p.type} | ${(p.values ?? []).join(', ')} | ${p.default ?? ''} |\n`;
    c += `\n## Estados\n\n| Estado | Gatilho |\n|---|---|\n${meta.states.map((s) => `| ${s.label} | ${s.trigger} |`).join('\n')}\n`;
    c += `\n## Tokens por estado (${def.brand}/${def.mode})\n`;
    for (const v of componentSpec(meta, maps[`${def.brand}-${def.mode}`], config.prefix)) {
      if (Object.keys(v.combo).length) c += `\n### ${Object.entries(v.combo).map(([k, x]) => `${k}: ${x}`).join(', ')}\n`;
      c += `\n| Estado | Parte | Propriedade | Token | Valor | Contraste |\n|---|---|---|---|---|---|\n`;
      for (const s of v.states) for (const r of s.rows) c += `| ${s.label} | ${r.part} | \`${r.property}\` | \`${r.token}\` | ${esc(r.resolved)} | ${r.contrast ? `${r.contrast.ratio}:1 ${r.contrast.exempt ? '(isento)' : r.contrast.pass ? '✓' : '✗'}` : ''} |\n`;
    }
    c += `\n## Contraste em todos os temas\n\n| Tema | Resultado |\n|---|---|\n`;
    for (const th of themes) {
      const fails = componentSpec(meta, maps[th.id], config.prefix).flatMap((v) => v.states.flatMap((s) => s.rows.filter((r) => r.contrast && !r.contrast.pass)));
      c += `| ${th.id} | ${fails.length ? `✗ ${fails.length} falha(s)` : '✓ AA'} |\n`;
    }
    const file = `${docsDir}/components/${meta.name.toLowerCase()}.md`;
    await fs.writeFile(path.join(root, file), c);
    written.push(file);
  }
  return written;
}
