// Helpers que dependem de Node (fs). Não importar no browser.
import fs from 'node:fs/promises';
import path from 'node:path';

export async function findRoot(start = process.cwd()) {
  let dir = path.resolve(start);
  while (true) {
    try { await fs.access(path.join(dir, 'dsp.config.json')); return dir; } catch {}
    const up = path.dirname(dir);
    if (up === dir) throw new Error('dsp.config.json não encontrado');
    dir = up;
  }
}
export async function loadConfig(root) {
  return JSON.parse(await fs.readFile(path.join(root, 'dsp.config.json'), 'utf8'));
}
async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.name.endsWith('.json')) out.push(p);
  }
  return out;
}
/** { 'tokens/primitives/color.json': {...} } */
export async function readTokenFiles(root, tokensDir = 'tokens') {
  const files = {};
  for (const abs of await walk(path.join(root, tokensDir))) {
    files[path.relative(root, abs).split(path.sep).join('/')] = JSON.parse(await fs.readFile(abs, 'utf8'));
  }
  return files;
}
export async function writeTokenFiles(root, files, only) {
  const written = [];
  for (const [rel, json] of Object.entries(files)) {
    if (only && !only.includes(rel)) continue;
    const abs = path.join(root, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, JSON.stringify(json, null, 2) + '\n');
    written.push(rel);
  }
  return written;
}

/** Caminhos do workspace declarados em dsp.config.json → paths (com padrões). */
export function workspacePaths(config) {
  return { tokens: config.tokensDir ?? 'tokens', components: 'components', docs: 'docs', dist: 'dist', ...(config.paths ?? {}) };
}

/** Lê todos os *.meta.json da pasta de componentes do workspace. */
export async function readMetas(root, config) {
  const base = path.join(root, workspacePaths(config ?? (await loadConfig(root))).components);
  const metas = [];
  let dirs = [];
  try { dirs = await fs.readdir(base, { withFileTypes: true }); } catch { return metas; }
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    for (const f of await fs.readdir(path.join(base, dir.name))) {
      if (f.endsWith('.meta.json')) metas.push(JSON.parse(await fs.readFile(path.join(base, dir.name, f), 'utf8')));
    }
  }
  return metas;
}

/** Workspace = pasta com dsp.config.json. Erro claro se não for. */
export async function assertWorkspace(dir) {
  const abs = path.resolve(dir);
  try { await fs.access(path.join(abs, 'dsp.config.json')); } catch { throw new Error(`${abs} não é um design system (falta dsp.config.json). Use "ds-studio init" para criar um.`); }
  return abs;
}
export { diagnoseCode, DIAGNOSE_DEFAULTS } from './diagnose-code.js';
