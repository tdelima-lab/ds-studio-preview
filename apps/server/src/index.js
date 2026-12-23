// DS Studio — servidor local (porta 4300).
// A ferramenta opera sobre um WORKSPACE: a pasta (repositório) de um design system, identificada pelo dsp.config.json.
// O servidor lê/escreve os tokens desse workspace, roda o Style Dictionary, conversa com o plugin do Figma
// e abre PRs no provedor git (GitHub, Gitea, GitLab) do workspace — nunca no repositório da ferramenta.
import express from 'express';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, readTokenFiles, writeTokenFiles, readMetas, workspacePaths, assertWorkspace, diagnoseCode } from '../../../packages/core/src/node.js';
import {
  resolveTheme, layerOf, allThemes, cssVarName, setTokenValue, deleteToken, tokensToFigma, figmaToTokens,
  diffTokenFiles, suggestBump, commitMessage, validate, componentSpec, contrastRatio,
  normalizeThemes, themeChain, tokenOrigin, brandFile, brandModeFile, ownFiles, isValidThemeId, pruneEmpty, flatten,
  analyzeGridBase, spacingFromTokens, spacingFromFigma, breakpointsFrom, effectiveGridBase, validGridBase, LAYOUT_PRESETS, layoutFromBreakpoints, validateLayoutGrid,
} from '../../../packages/core/src/index.js';
import { build, PLATFORMS } from '../../../packages/builder/build.mjs';
import { generateDocs } from '../../../packages/builder/docs.mjs';
import { initWorkspace } from '../../../packages/builder/init.mjs';
import { git, repoInfo, tokenFilesAtHead, createPullRequest, checkProvider, branchStatus, syncWithBase, startBranch } from './git.js';
import { publicProviders, getProvider } from './providers.js';
import { guard, pairingStore } from './guard.js';
import { dsError } from '../../../packages/core/src/errors.js';
import { exportPackage, exportPreview, EXPORT_FORMATS } from '../../../packages/core/src/export.js';
import { zipSync, strToU8 } from 'fflate';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOOL_ROOT = path.resolve(here, '../../..');
const PORT = Number(process.env.PORT ?? 4300);
// Segredos e preferências são do designer (ficam na ferramenta, fora de qualquer repositório).
const SECRETS = path.join(TOOL_ROOT, '.dsp/secrets.json');
const WS_STATE = path.join(TOOL_ROOT, '.dsp/workspace.json');
const DEFAULT_GOVERNED = ['tokens', 'components', 'docs', 'stories', 'diagnostics', 'dsp.config.json'];

// ---------- Workspace ----------
let ROOT = null;
const readWsState = async () => { try { return JSON.parse(await fs.readFile(WS_STATE, 'utf8')); } catch { return { current: null, recent: [] }; } };
async function setWorkspace(dir) {
  const abs = await assertWorkspace(dir);
  ROOT = abs;
  const st = await readWsState();
  st.current = abs;
  st.recent = [abs, ...(st.recent ?? []).filter((r) => r !== abs)].slice(0, 8);
  await fs.mkdir(path.dirname(WS_STATE), { recursive: true });
  await fs.writeFile(WS_STATE, JSON.stringify(st, null, 2));
  return abs;
}
try {
  const initial = process.env.DS_WORKSPACE || (await readWsState()).current;
  if (initial) await setWorkspace(initial);
} catch (e) { console.warn(`! Workspace inicial ignorado: ${e.message}`); }

/** Design systems ao lado do ds-studio (pastas irmãs com dsp.config.json). */
async function siblingWorkspaces() {
  const parent = path.dirname(TOOL_ROOT);
  const out = [];
  for (const e of await fs.readdir(parent, { withFileTypes: true }).catch(() => [])) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    const dir = path.join(parent, e.name);
    try { await fs.access(path.join(dir, 'dsp.config.json')); out.push(dir); } catch {}
  }
  return out;
}

const app = express();
// Antes de tudo (inclusive de ler o corpo): só a plataforma e o plugin pareado passam. Regras em guard.js.
const pairing = await pairingStore(path.join(TOOL_ROOT, '.dsp/figma-pairing.json'));
app.use(guard(pairing.get));
app.use(express.json({ limit: '20mb' }));
const h = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => res.status(e.status ?? 500).json({ error: e.message, code: e.code, params: e.params, log: e.log, pushed: e.pushed, branch: e.branch }));

app.get('/api/health', (_, res) => res.json({ ok: true, tool: TOOL_ROOT, workspace: ROOT }));
app.get('/api/workspace', h(async (_, res) => {
  const st = await readWsState();
  let info = null;
  if (ROOT) {
    const cfg = await loadConfig(ROOT);
    info = { path: ROOT, name: path.basename(ROOT), git: cfg.git, repo: await repoInfo(ROOT) };
  }
  res.json({ current: info, recent: (st.recent ?? []).filter((r) => r !== ROOT), found: (await siblingWorkspaces()).filter((d) => d !== ROOT), parent: path.dirname(TOOL_ROOT), tool: TOOL_ROOT });
}));
app.put('/api/workspace', h(async (req, res) => {
  const dir = String(req.body?.path ?? '').replace(/^~(?=\/|$)/, process.env.HOME ?? '~');
  if (path.resolve(dir) === TOOL_ROOT) throw dsError('WORKSPACE_IS_TOOL', {}, { status: 400, message: 'Essa é a pasta da própria ferramenta.' });
  const abs = await setWorkspace(dir).catch(() => { throw dsError('WORKSPACE_INVALID', { path: dir }, { status: 400, message: `${dir} não é um design system (falta dsp.config.json).` }); });
  bridge.pending = null; bridge.queue = []; activity.length = 0;
  track('workspace', 'workspaceOpened', { path: abs });
  res.json({ ok: true, path: abs });
}));
app.post('/api/workspace/init', h(async (req, res) => {
  const { path: dir, owner, repo, provider } = req.body ?? {};
  const target = path.isAbsolute(dir) ? dir : path.join(path.dirname(TOOL_ROOT), dir);
  const abs = await initWorkspace(target.replace(/^~(?=\/|$)/, process.env.HOME ?? '~'), { owner, repo, provider }).catch((e) => { throw dsError(/já é um design system/.test(e.message) ? 'WORKSPACE_EXISTS' : 'WORKSPACE_NOT_EMPTY', { path: dir }, { status: 400, message: e.message }); });
  await setWorkspace(abs);
  track('workspace', 'workspaceCreated', { path: abs });
  res.json({ ok: true, path: abs });
}));

// ---------- Escolher pasta sem digitar o caminho ----------
// O navegador não entrega o caminho de uma pasta escolhida (segurança), então quem navega é o servidor local:
// lista só NOMES de pastas, sem ler conteúdo. No macOS também abre o seletor nativo (Finder) via osascript.
const HOME = process.env.HOME || process.env.USERPROFILE || '/';
const homeTilde = (p) => (HOME !== '/' && p.startsWith(HOME) ? '~' + p.slice(HOME.length) : p);
const STYLE_HINT = /\.(s?css|sass|less)$/i;
app.get('/api/fs/dirs', h(async (req, res) => {
  const dir = path.resolve(String(req.query.path || '').trim().replace(/^~(?=\/|$)/, HOME) || HOME);
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => { throw dsError('FS_NOT_READABLE', { path: homeTilde(dir) }, { status: 400, message: `Não consegui abrir ${dir}` }); });
  const showHidden = req.query.hidden === '1';
  const dirs = [];
  let styles = 0;
  for (const e of entries) {
    if (!e.isDirectory()) { if (STYLE_HINT.test(e.name)) styles++; continue; }
    if (!showHidden && e.name.startsWith('.')) continue;
    if (e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    const has = async (f) => fs.access(path.join(p, f)).then(() => true, () => false);
    dirs.push({ name: e.name, path: p, package: await has('package.json'), workspace: await has('dsp.config.json'), git: await has('.git') });
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  const shortcuts = [
    { id: 'home', path: HOME },
    { id: 'documents', path: path.join(HOME, 'Documents') },
    { id: 'desktop', path: path.join(HOME, 'Desktop') },
    { id: 'tool', path: path.dirname(TOOL_ROOT) },
  ];
  const okShortcuts = [];
  for (const s of shortcuts) if (await fs.access(s.path).then(() => true, () => false)) okShortcuts.push({ ...s, label: homeTilde(s.path) });
  res.json({ path: dir, label: homeTilde(dir), parent: path.dirname(dir) !== dir ? path.dirname(dir) : null, entries: dirs.slice(0, 500), truncated: dirs.length > 500, styles, shortcuts: okShortcuts, native: process.platform === 'darwin' });
}));
app.post('/api/fs/pick-native', h(async (req, res) => {
  if (process.platform !== 'darwin') throw dsError('FS_NATIVE_UNAVAILABLE', {}, { status: 501, message: 'Seletor nativo só no macOS' });
  const { execFile } = await import('node:child_process');
  const prompt = String(req.body?.prompt ?? 'DS Studio').replace(/["\\]/g, '');
  const start = req.body?.start ? String(req.body.start).replace(/^~(?=\/|$)/, HOME).replace(/["\\]/g, '') : '';
  const script = `POSIX path of (choose folder with prompt "${prompt}"${start ? ` default location (POSIX file "${start}")` : ''})`;
  execFile('osascript', ['-e', script], { timeout: 5 * 60 * 1000 }, (err, stdout, stderr) => {
    if (err) return /-128|cancel/i.test(String(stderr) + err.message) ? res.json({ cancelled: true }) : res.status(500).json({ error: String(stderr || err.message), code: 'FS_NATIVE_FAILED' });
    res.json({ path: stdout.trim().replace(/\/$/, '') });
  });
}));

// Sem workspace, só as rotas acima (e o ping do plugin) respondem.
app.use('/api', (req, res, next) => {
  if (ROOT || ['/figma/ping', '/figma/status', '/figma/pairing'].some((p) => req.path.startsWith(p))) return next();
  res.status(409).json({ error: 'Nenhum design system aberto.', code: 'NO_WORKSPACE' });
});

// Componentes e tokens do workspace servidos para o preview da plataforma (ES modules nativos).
app.use('/ws/components', (req, res, next) => (ROOT ? loadConfig(ROOT).then((c) => express.static(path.join(ROOT, workspacePaths(c).components))(req, res, next)) : res.sendStatus(404)));
app.get('/ws/tokens.css', h(async (_, res) => res.type('text/css').send(await fs.readFile(path.join(await DIST(), 'web/tokens.css'), 'utf8'))));

const config = () => loadConfig(ROOT);
const DIST = async () => path.join(ROOT, workspacePaths(await config()).dist);
const governed = async () => {
  const list = (await config()).governed ?? DEFAULT_GOVERNED;
  const ok = [];
  for (const g of list) { try { await fs.access(path.join(ROOT, g)); ok.push(g); } catch {} }
  return ok;
};
// Autoria dos commits é do designer, não do repositório.
const PROFILE = path.join(TOOL_ROOT, '.dsp/profile.json');
const readProfile = async () => { try { return JSON.parse(await fs.readFile(PROFILE, 'utf8')); } catch { return {}; } };
const files = async () => readTokenFiles(ROOT, (await config()).tokensDir);
const readSecrets = async () => { try { return JSON.parse(await fs.readFile(SECRETS, 'utf8')); } catch { return {}; } };
// Como autenticar no provedor (hoje só o Bitbucket usa): { kind: 'api' | 'access', email }.
// Fica no .dsp/secrets.json, junto do token — é da pessoa, não do design system.
const gitAuth = async (provider) => (await readSecrets()).auth?.[provider ?? 'github'] ?? {};
const withAuth = async (git, override) => ({ ...git, auth: { ...(await gitAuth(git.provider)), ...(override ?? {}) } });
// Token por provedor: env (GIT_TOKEN / GITHUB_TOKEN / GITEA_TOKEN / GITLAB_TOKEN) ou .dsp/secrets.json
const gitToken = async () => {
  const { git } = await config();
  const id = git.provider ?? 'github';
  const env = process.env.GIT_TOKEN || process.env[`${id.toUpperCase()}_TOKEN`];
  const sec = await readSecrets();
  return env || sec.tokens?.[id] || (id === 'gitea' ? sec.giteaToken : undefined);
};

// ---------- Activity log (linha do tempo do processo, usada na Visão geral e no artigo) ----------
const activity = [];
// Atividade guarda código + parâmetros; a interface traduz (activity.<code> em PT/EN). detail é só fallback.
const track = (kind, code, params = {}) => { activity.unshift({ at: new Date().toISOString(), kind, code, params }); activity.length = Math.min(activity.length, 100); };

app.get('/api/activity', (_, res) => res.json(activity));

// ---------- Config ----------
app.get('/api/config', h(async (_, res) => {
  const cfg = await config();
  res.json({ ...cfg, author: (await readProfile()).author ?? { name: '', email: '' }, workspace: { path: ROOT, name: path.basename(ROOT) }, secrets: { gitToken: Boolean(await gitToken()), auth: await gitAuth(cfg.git?.provider) }, platformsAvailable: PLATFORMS, gitProviders: publicProviders() });
}));
app.put('/api/config', h(async (req, res) => {
  const cfg = await config();
  const { git, platforms, secrets, author } = req.body;
  if (git) cfg.git = { ...cfg.git, ...git };
  if (platforms) cfg.platforms = platforms;
  delete cfg.author;
  if (git || platforms) await fs.writeFile(path.join(ROOT, 'dsp.config.json'), JSON.stringify(cfg, null, 2) + '\n');
  if (author) {
    await fs.mkdir(path.dirname(PROFILE), { recursive: true });
    await fs.writeFile(PROFILE, JSON.stringify({ ...(await readProfile()), author }, null, 2));
  }
  if (secrets?.gitToken !== undefined || secrets?.auth) {
    const id = cfg.git.provider ?? 'github';
    const sec = await readSecrets();
    if (secrets.gitToken !== undefined) sec.tokens = { ...(sec.tokens ?? {}), [id]: secrets.gitToken };
    if (secrets.auth) sec.auth = { ...(sec.auth ?? {}), [id]: { kind: secrets.auth.kind === 'access' ? 'access' : 'api', email: String(secrets.auth.email ?? '').trim() } };
    await fs.mkdir(path.dirname(SECRETS), { recursive: true });
    await fs.writeFile(SECRETS, JSON.stringify(sec, null, 2), { mode: 0o600 });
  }
  track('config', 'configSaved');
  res.json({ ok: true });
}));
app.get('/api/git/check', h(async (_, res) => res.json(await checkProvider(await withAuth((await config()).git), await gitToken(), ROOT))));
// Testa valores ainda não salvos (formulário de Configurações). Sem token no corpo, usa o já salvo do mesmo provedor.
app.post('/api/git/check', h(async (req, res) => {
  const saved = await config();
  const git = { ...saved.git, ...(req.body?.git ?? {}) };
  let token = req.body?.token;
  if (!token) {
    const sec = await readSecrets();
    const id = git.provider ?? 'github';
    token = process.env.GIT_TOKEN || process.env[`${id.toUpperCase()}_TOKEN`] || sec.tokens?.[id] || (id === 'gitea' ? sec.giteaToken : undefined);
  }
  res.json(await checkProvider(await withAuth(git, req.body?.auth), token, ROOT));
}));

// ---------- Tokens ----------
app.get('/api/tokens', h(async (_, res) => {
  const cfg = await config();
  const f = await files();
  res.json({ files: f, layers: Object.fromEntries(Object.keys(f).map((k) => [k, layerOf(cfg, k)])), themes: allThemes(cfg) });
}));

function serializeTheme(cfg, map, brand) {
  return [...map.values()].map((t) => ({
    name: t.name, value: t.value, resolved: t.resolved, type: t.type, file: t.file, chain: t.chain, error: t.error, errorCode: t.errorCode, errorParams: t.errorParams,
    description: t.description, layer: layerOf(cfg, t.file), cssVar: cssVarName(t.path, cfg.prefix),
    origin: tokenOrigin(cfg, brand, t),
    // camada "de verdade" do papel: um override de semântico continua sendo semântico
    baseLayer: t.overrides ? layerOf(cfg, baseFileOf(cfg, map, t)) : layerOf(cfg, t.file),
  }));
}
// arquivo da primeira definição (camada compartilhada) de um token sobrescrito
function baseFileOf(cfg, map, t) { let f = t.file; let o = t.overrides; while (o) { f = o.file; o = null; } return f; }

app.get('/api/theme', h(async (req, res) => {
  const cfg = await config();
  const { brand = cfg.themes.default.brand, mode = cfg.themes.default.mode } = req.query;
  res.json({ brand, mode, parent: normalizeThemes(cfg).find((t) => t.id === brand)?.extends ?? null, tokens: serializeTheme(cfg, resolveTheme(cfg, await files(), brand, mode), brand) });
}));

// ---------- Temas derivados ----------
app.get('/api/themes', h(async (_, res) => {
  const cfg = await config();
  const f = await files();
  res.json(normalizeThemes(cfg).map((t) => {
    const own = [brandFile(cfg, t.id), ...cfg.themes.modes.map((m) => brandModeFile(cfg, t.id, m))];
    const overrides = own.reduce((n, file) => n + flatten(f[file] ?? {}, { file }).length, 0);
    const { chain, error } = themeChain(cfg, t.id);
    return { ...t, chain, error: error?.code, errorParams: error, overrides, children: normalizeThemes(cfg).filter((c) => c.extends === t.id).map((c) => c.id) };
  }));
}));

app.post('/api/themes', h(async (req, res) => {
  const { id, extends: parent, label } = req.body ?? {};
  const cfg = await config();
  if (!isValidThemeId(id)) throw dsError('THEME_INVALID_ID', { id }, { message: `Id inválido: ${id}` });
  if (normalizeThemes(cfg).some((t) => t.id === id)) throw dsError('THEME_EXISTS', { id }, { message: `Tema ${id} já existe` });
  if (!normalizeThemes(cfg).some((t) => t.id === parent)) throw dsError('THEME_PARENT_UNKNOWN', { parent }, { message: `Tema pai ${parent} não existe` });
  cfg.themes.brands.push({ id, extends: parent, ...(label ? { label } : {}) });
  await fs.writeFile(path.join(ROOT, 'dsp.config.json'), JSON.stringify(cfg, null, 2) + '\n');
  const file = brandFile(cfg, id);
  await writeTokenFiles(ROOT, { [file]: { $description: `${label ?? id} — deriva de ${parent}. Só o que muda fica aqui.` } }, [file]);
  track('theme', 'themeCreated', { id, parent });
  res.json({ ok: true, id, file });
}));

/** Sobrescreve um token só neste tema. Semântico → arquivo marca × modo; o resto → arquivo da marca. */
app.put('/api/themes/:id/override', h(async (req, res) => {
  const cfg = await config();
  const { id } = req.params;
  const { mode = cfg.themes.default.mode, name, value } = req.body ?? {};
  const f = await files();
  const map = resolveTheme(cfg, f, id, mode);
  const t = map.get(name);
  if (!t) throw dsError('TOKEN_NOT_FOUND', { name }, { status: 404, message: `Token ${name} não existe no tema ${id}` });
  const layer = layerOf(cfg, baseFileOf(cfg, map, t));
  const file = layer === 'semantic' ? brandModeFile(cfg, id, mode) : brandFile(cfg, id);
  f[file] = setTokenValue(f[file] ?? {}, name.split('.'), value, { $type: t.type });
  await writeTokenFiles(ROOT, f, [file]);
  track('theme', 'themeOverride', { theme: layer === 'semantic' ? `${id} (${mode})` : id, name, value: String(value) });
  res.json({ ok: true, file, layer });
}));

/** Volta ao herdado: apaga o override deste tema (no arquivo de marca e no de marca × modo). */
app.delete('/api/themes/:id/override', h(async (req, res) => {
  const cfg = await config();
  const { id } = req.params;
  const { mode = cfg.themes.default.mode, name } = req.body ?? {};
  const f = await files();
  const changed = [];
  for (const file of [brandFile(cfg, id), brandModeFile(cfg, id, mode)]) {
    if (!f[file] || !flatten(f[file], { file }).some((t) => t.name === name)) continue;
    f[file] = pruneEmpty(deleteToken(f[file], name.split('.')));
    changed.push(file);
  }
  await writeTokenFiles(ROOT, f, changed);
  track('theme', 'themeReverted', { theme: id, name });
  res.json({ ok: true, files: changed });
}));

/** O que o tema muda em relação ao pai, por modo. */
app.get('/api/themes/:id/diff', h(async (req, res) => {
  const cfg = await config();
  const { id } = req.params;
  const mode = req.query.mode ?? cfg.themes.default.mode;
  const parent = normalizeThemes(cfg).find((t) => t.id === id)?.extends;
  if (!parent) return res.json({ parent: null, changes: [] });
  const f = await files();
  const mine = resolveTheme(cfg, f, id, mode);
  const theirs = resolveTheme(cfg, f, parent, mode);
  const changes = [];
  for (const t of mine.values()) {
    const p = theirs.get(t.name);
    const own = tokenOrigin(cfg, id, t).kind === 'own';
    if (own || String(p?.resolved) !== String(t.resolved)) {
      changes.push({ name: t.name, own, value: t.value, resolved: t.resolved, parentValue: p?.value, parentResolved: p?.resolved, type: t.type, layer: layerOf(cfg, t.file) });
    }
  }
  // overrides primeiro; depois o que muda por consequência (aliases que apontam para um override)
  changes.sort((a, b) => Number(b.own) - Number(a.own) || a.name.localeCompare(b.name));
  res.json({ parent, mode, changes });
}));

app.put('/api/tokens/value', h(async (req, res) => {
  const { file, name, value, type, description } = req.body;
  const f = await files();
  if (!file?.startsWith('tokens/')) throw dsError('INVALID_FILE', { file }, { status: 400, message: 'Arquivo inválido' });
  const extra = {};
  if (type) extra.$type = type;
  if (description !== undefined) extra.$description = description;
  f[file] = setTokenValue(f[file] ?? {}, name.split('.'), value, extra);
  await writeTokenFiles(ROOT, f, [file]);
  track('token', 'tokenSet', { name, value: String(value), file });
  res.json({ ok: true });
}));
app.delete('/api/tokens/value', h(async (req, res) => {
  const { file, name } = req.body;
  const f = await files();
  f[file] = deleteToken(f[file], name.split('.'));
  await writeTokenFiles(ROOT, f, [file]);
  track('token', 'tokenRemoved', { name });
  res.json({ ok: true });
}));

app.get('/api/validate', h(async (_, res) => {
  const cfg = await config();
  res.json(validate(cfg, await files(), await readMetas(ROOT, cfg)));
}));
app.get('/api/contrast', (req, res) => res.json({ ratio: contrastRatio(req.query.fg, req.query.bg) }));

// ---------- Componentes ----------
app.get('/api/components', h(async (req, res) => {
  const cfg = await config();
  const metas = await readMetas(ROOT, cfg);
  const { brand = cfg.themes.default.brand, mode = cfg.themes.default.mode } = req.query;
  const map = resolveTheme(cfg, await files(), brand, mode);
  res.json(metas.map((m) => ({ meta: m, spec: componentSpec(m, map, cfg.prefix) })));
}));

// ---------- Build (Style Dictionary) ----------
app.post('/api/build', h(async (req, res) => {
  const cfg = await config();
  const lines = [];
  const issues = validate(cfg, await files(), await readMetas(ROOT, cfg));
  const errors = issues.filter((i) => i.level === 'error');
  if (errors.length && !req.body?.force) return res.status(422).json({ error: `${errors.length} erro(s) de validação.`, code: 'BUILD_BLOCKED', params: { count: errors.length }, issues });
  const manifest = await build({ root: ROOT, platforms: req.body?.platforms ?? cfg.platforms, log: (l) => lines.push(l) });
  const docs = await generateDocs(ROOT);
  lines.push(...docs.map((d) => `✓ ${d}`));
  track('build', 'built', { platforms: manifest.platforms.join(', '), n: manifest.outputs.length });
  res.json({ manifest, log: lines, issues });
}));
app.get('/api/build/manifest', h(async (_, res) => {
  try { res.json(JSON.parse(await fs.readFile(path.join(await DIST(), 'manifest.json'), 'utf8'))); } catch { res.json(null); }
}));
app.get('/api/build/file', h(async (req, res) => {
  const p = path.normalize(String(req.query.path ?? '')).replace(/^(\.\.[/\\])+/, '');
  res.type('text/plain').send(await fs.readFile(path.join(await DIST(), p), 'utf8'));
}));

// ---------- Exportar JSON (W3C DTCG ou legado do Style Dictionary) ----------
const exportOpts = (q) => ({
  format: EXPORT_FORMATS[q.format] ? q.format : 'dtcg',
  scope: q.scope === 'resolved' ? 'resolved' : 'source',
  themes: q.themes ? String(q.themes).split(',').filter(Boolean) : undefined,
});
app.get('/api/export/preview', h(async (req, res) => {
  const cfg = await config();
  const f = await files();
  const opts = exportOpts(req.query);
  const pkg = exportPackage(cfg, f, opts);
  const bytes = pkg.reduce((n, p) => n + JSON.stringify(p.json, null, 2).length, 0);
  res.json({ ...exportPreview(cfg, f, { scope: opts.scope, theme: opts.themes?.[0] }), files: pkg.map((p) => p.path), bytes, formats: Object.fromEntries(Object.entries(EXPORT_FORMATS).map(([k, v]) => [k, v.label])) });
}));
app.get('/api/export/download', h(async (req, res) => {
  const cfg = await config();
  const opts = exportOpts(req.query);
  const pkg = exportPackage(cfg, await files(), opts);
  const base = `${path.basename(ROOT)}-tokens-${opts.format}-${opts.scope}`;
  if (req.query.output === 'json') {
    // JSON único: { "<caminho>": conteúdo } — mantém as camadas separadas (mesclar perderia a ordem dos overrides)
    res.set('Content-Disposition', `attachment; filename="${base}.json"`);
    return res.type('application/json').send(JSON.stringify(Object.fromEntries(pkg.map((p) => [p.path, p.json])), null, 2));
  }
  const zip = zipSync(Object.fromEntries(pkg.map((p) => [`${base}/${p.path}`, strToU8(JSON.stringify(p.json, null, 2) + '\n')])));
  track('export', opts.scope === 'resolved' ? 'exportedResolved' : 'exportedSource', { format: EXPORT_FORMATS[opts.format].label, n: pkg.length });
  res.set('Content-Disposition', `attachment; filename="${base}.zip"`);
  res.type('application/zip').send(Buffer.from(zip));
}));

// ---------- Ponte do plugin Figma ----------
const bridge = { lastPing: 0, plugin: null, queue: [], pending: null, lastPush: null };
// Código que a pessoa digita uma vez no plugin. Gerar outro desconecta quem usava o anterior.
app.get('/api/figma/pairing', (_, res) => res.json({ code: pairing.get() }));
app.post('/api/figma/pairing', h(async (_, res) => {
  const code = await pairing.renew();
  bridge.lastPing = 0; bridge.plugin = null; bridge.queue = [];
  track('figma', 'figmaPairingRenewed');
  res.json({ code });
}));
app.post('/api/figma/ping', (req, res) => {
  bridge.lastPing = Date.now();
  bridge.plugin = req.body ?? null;
  res.json({ request: bridge.queue.shift() ?? null });
});
app.post('/api/figma/request', (req, res) => {
  const kind = req.body?.kind;
  if (!['pull', 'push'].includes(kind)) return res.status(400).json({ error: 'kind deve ser pull ou push', code: 'FIGMA_KIND_INVALID' });
  const r = { id: Date.now().toString(36), kind, at: new Date().toISOString() };
  bridge.queue.push(r);
  track('figma', kind === 'pull' ? 'figmaPullRequested' : 'figmaPushRequested');
  res.json(r);
});
app.get('/api/figma/status', (_, res) => res.json({
  connected: Date.now() - bridge.lastPing < 6000, lastPing: bridge.lastPing || null, plugin: bridge.plugin,
  queue: bridge.queue, pending: bridge.pending && { ...bridge.pending, files: undefined, payload: undefined }, lastPush: bridge.lastPush,
}));
app.get('/api/figma/export', h(async (_, res) => res.json(tokensToFigma(await config(), await files()))));
// Calcula a pendência de uma leitura do Figma (diff + coleções sem mapeamento) contra o repositório atual.
async function computePending(payload, receivedAt = new Date().toISOString()) {
  const cfg = await config();
  const current = await files();
  const { files: next, warnings, unmapped, origin, fileOrigin } = figmaToTokens(cfg, current, payload);
  // Cada mudança leva a coleção e o modo do Figma de onde veio (removidos: pelo arquivo) — a revisão agrupa assim.
  const diff = diffTokenFiles(current, next, cfg).map((c) => ({ ...c, ...(origin[`${c.file}::${c.name}`] ?? fileOrigin[c.file] ?? {}) }));
  // Coleções ignoradas também aparecem na revisão, fechadas, com o que têm dentro.
  const ignoredInfo = (payload.collections ?? []).filter((c) => (cfg.figma.ignore ?? []).includes(c.name))
    .map((c) => ({ name: c.name, modes: c.modes, variables: c.variables.length }));
  return { receivedAt, payload, diff, warnings, unmapped, ignored: cfg.figma.ignore ?? [], ignoredInfo, collections: (payload.collections ?? []).map((c) => ({ name: c.name, modes: c.modes, variables: c.variables.length })), bump: suggestBump(diff),
    stats: { collections: payload.collections?.length ?? 0, variables: payload.collections?.reduce((n, c) => n + c.variables.length, 0) ?? 0 } };
}
app.post('/api/figma/import', h(async (req, res) => {
  const payload = req.body?.payload ?? req.body;
  bridge.pending = await computePending(payload);
  await saveFigmaRead(payload, bridge.pending.receivedAt);
  track('figma', 'figmaReceived', { n: bridge.pending.diff.length });
  res.json({ diff: bridge.pending.diff, warnings: bridge.pending.warnings, unmapped: bridge.pending.unmapped });
}));

// Coleção do Figma sem mapeamento: a pessoa decide na revisão — ignorar (figma.ignore) ou mapear para uma camada.
// Fica no dsp.config.json (decisão do time, revisada por PR). Se há leitura pendente, ela é recalculada na hora.
const slugFile = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'colecao';
app.post('/api/figma/collections', h(async (req, res) => {
  const { name, action, layer } = req.body ?? {};
  const file = path.join(ROOT, 'dsp.config.json');
  const raw = JSON.parse(await fs.readFile(file, 'utf8'));
  raw.figma = raw.figma ?? { collections: [] };
  raw.figma.collections = raw.figma.collections ?? [];
  const ignore = new Set(raw.figma.ignore ?? []);
  const col = bridge.pending?.payload?.collections?.find((c) => c.name === name);
  if (action === 'ignore') { ignore.add(name); raw.figma.collections = raw.figma.collections.filter((c) => c.name !== name); }
  else if (action === 'unignore') ignore.delete(name);
  else if (action === 'map') {
    if (!col) throw dsError('FIGMA_NOTHING_PENDING', {}, { status: 400, message: 'Leia o Figma de novo para mapear esta coleção' });
    const L = (await config()).layers;
    let modes;
    if (layer === 'semantic') {
      const themeModes = (await config()).themes.modes;
      const extra = col.modes.filter((m) => !themeModes.includes(m));
      if (extra.length) throw dsError('FIGMA_MAP_MODES', { modes: extra.join(', '), theme: themeModes.join(', ') }, { status: 400, message: 'Modos da coleção não batem com os modos dos temas' });
      modes = Object.fromEntries(col.modes.map((m) => [m, L.semantic.replace('{mode}', m)]));
    } else {
      if (col.modes.length > 1) throw dsError('FIGMA_MAP_SINGLE_MODE', { n: col.modes.length }, { status: 400, message: 'Esta camada aceita só coleções de um modo' });
      const dir = layer === 'primitives' ? L.primitives : layer === 'foundation' ? L.foundation : null;
      if (layer === 'other') modes = { [col.modes[0]]: `${(await config()).tokensDir ?? 'tokens'}/other/${slugFile(name)}.json` };
      else if (!dir) throw dsError('FIGMA_MAP_LAYER', { layer: String(layer) }, { status: 400, message: 'Camada inválida' });
      else modes = { [col.modes[0]]: dir.endsWith('/') ? `${dir}${dir === L.primitives ? '' : `${slugFile(name)}.json`}` : dir };
    }
    raw.figma.collections = raw.figma.collections.filter((c) => c.name !== name).concat([{ name, modes }]);
    ignore.delete(name);
  } else throw dsError('FIGMA_COLLECTION_ACTION', { action: String(action) }, { status: 400, message: 'Ação inválida' });
  raw.figma.ignore = [...ignore];
  if (!raw.figma.ignore.length) delete raw.figma.ignore;
  await fs.writeFile(file, JSON.stringify(raw, null, 2) + '\n');
  track('figma', action === 'map' ? 'figmaCollectionMapped' : action === 'ignore' ? 'figmaCollectionIgnored' : 'figmaCollectionRestored', { name, layer: layer ?? '' });
  if (bridge.pending) bridge.pending = await computePending(bridge.pending.payload, bridge.pending.receivedAt);
  res.json({ ok: true, pending: bridge.pending && { ...bridge.pending, payload: undefined } });
}));
app.post('/api/figma/apply', h(async (req, res) => {
  if (!bridge.pending) throw dsError('FIGMA_NOTHING_PENDING', {}, { status: 400, message: 'Nada pendente do Figma' });
  const cfg = await config();
  const current = await files();
  const { files: next } = figmaToTokens(cfg, current, bridge.pending.payload, { keepRemoved: Boolean(req.body?.keepRemoved) });
  const only = req.body?.names ? new Set(req.body.names) : null;
  let finalFiles = next;
  if (only) { // aplica só os tokens selecionados
    finalFiles = structuredClone(current);
    for (const c of diffTokenFiles(current, next, cfg)) {
      if (!only.has(`${c.file}::${c.name}`)) continue;
      const tokenPath = c.name.split('.');
      if (c.kind === 'removed') { finalFiles[c.file] = deleteToken(finalFiles[c.file], tokenPath); continue; }
      // Leva o token inteiro ($type, $description), não só o valor: token novo sem $type quebrava a validação e o build.
      const node = tokenPath.reduce((o, k) => o?.[k], next[c.file]) ?? {};
      const extra = Object.fromEntries(['$type', '$description'].filter((k) => node[k] !== undefined).map((k) => [k, node[k]]));
      finalFiles[c.file] = setTokenValue(finalFiles[c.file] ?? {}, tokenPath, c.after, extra);
    }
  }
  const changedFiles = [...new Set(diffTokenFiles(current, finalFiles, cfg).map((c) => c.file))];
  await writeTokenFiles(ROOT, finalFiles, changedFiles);
  bridge.pending = null;
  track('figma', 'figmaApplied', { n: changedFiles.length });
  res.json({ ok: true, files: changedFiles });
}));
app.delete('/api/figma/pending', (_, res) => { bridge.pending = null; res.json({ ok: true }); });
app.post('/api/figma/pushed', (req, res) => { bridge.lastPush = { at: new Date().toISOString(), ...req.body }; track('figma', 'figmaPushed', { created: req.body?.created ?? 0, updated: req.body?.updated ?? 0 }); res.json({ ok: true }); });

// ---------- Visão geral: saúde do design system e mapa de temas ----------
// A última leitura do Figma fica na pasta da ferramenta (.dsp), por workspace: assim a paridade Figma × repositório
// continua medível depois de aplicar e de reiniciar o servidor. Não é decisão do time, então não vai para o repositório.
const figmaReadFile = () => path.join(TOOL_ROOT, '.dsp/figma-last', `${crypto.createHash('sha1').update(String(ROOT)).digest('hex').slice(0, 12)}.json`);
async function saveFigmaRead(payload, at) {
  try { await fs.mkdir(path.dirname(figmaReadFile()), { recursive: true }); await fs.writeFile(figmaReadFile(), JSON.stringify({ at, payload })); } catch {}
}
const readFigmaRead = async () => { try { return JSON.parse(await fs.readFile(figmaReadFile(), 'utf8')); } catch { return null; } };

// Quem mexeu por último num conjunto de arquivos: o que ainda não foi commitado é de quem está usando a plataforma
// (perfil local); o resto vem do git log. Sem repositório, não há como saber: null.
// O repositório e o status são lidos uma vez por requisição (gitContext); cada conjunto só filtra e roda o próprio log.
async function gitContext() {
  if (!(await repoInfo(ROOT)).isRepo) return { isRepo: false };
  const status = ((await git(ROOT, ['status', '--porcelain', '--untracked-files=all'], { allowFail: true })) || '').split('\n').filter(Boolean).map((l) => l.slice(3));
  return { isRepo: true, dirty: status, author: (await readProfile()).author ?? {} };
}
const under = (file, p) => file === p || file.startsWith(p.endsWith('/') ? p : `${p}/`);
async function lastChange(ctx, paths) {
  const rel = paths.filter(Boolean);
  if (!rel.length || !ctx.isRepo) return null;
  const dirty = ctx.dirty.filter((f) => rel.some((p) => under(f, p)));
  if (dirty.length) {
    let at = 0;
    for (const f of dirty) { try { at = Math.max(at, (await fs.stat(path.join(ROOT, f))).mtimeMs); } catch {} }
    return { uncommitted: true, files: dirty.length, at: at ? new Date(at).toISOString() : null, by: ctx.author.name || null, email: ctx.author.email || null };
  }
  const out = await git(ROOT, ['log', '-1', '--format=%h%x1f%an%x1f%ae%x1f%aI%x1f%s', '--', ...rel], { allowFail: true });
  if (!out) return null;
  const [hash, by, email, at, subject] = out.split('\x1f');
  return { uncommitted: false, hash, by, email, at, subject };
}

// Cada medida vai de 0 a 1 e diz de onde veio. null = ainda não dá para medir (a interface explica como).
async function healthScores(cfg, current) {
  const scores = {};

  // 1. Figma × repositório: a última leitura das Variables comparada com os tokens de agora.
  const read = await readFigmaRead();
  if (read?.payload) {
    const { files: next, unmapped, origin } = figmaToTokens(cfg, current, read.payload);
    const diff = diffTokenFiles(current, next, cfg);
    // origin = um registro por valor que veio do Figma (variable × modo mapeado)
    const total = Object.keys(origin).length;
    const unmappedVars = (unmapped ?? []).reduce((n, u) => n + (u.variables ?? 0) * Math.max(1, u.modes?.length ?? 1), 0);
    const added = diff.filter((c) => c.kind === 'added').length;
    const changed = diff.filter((c) => c.kind === 'changed').length;
    const removed = diff.filter((c) => c.kind === 'removed').length;
    const same = Math.max(0, total - added - changed);
    const base = total + removed + unmappedVars;
    scores.figmaRepo = { value: base ? same / base : null, same, added, changed, removed, unmapped: unmappedVars, at: read.at };
  } else scores.figmaRepo = { value: null, reason: 'noFigmaRead' };

  // 2. Figma × código da lib: o relatório de reconciliação mais recente (diagnostics/reconcile/*.json).
  const rdir = path.join(ROOT, DIAG_DIR, 'reconcile');
  const rfile = (await fs.readdir(rdir).catch(() => [])).filter((f) => f.endsWith('.json')).sort().reverse()[0];
  const rep = rfile && JSON.parse(await fs.readFile(path.join(rdir, rfile), 'utf8').catch(() => 'null'));
  if (rep?.summary) {
    const { equal = 0, different = 0, onlyFigma = 0, onlyCode = 0 } = rep.summary;
    scores.figmaCode = { value: equal + different ? equal / (equal + different) : null, equal, different, onlyFigma, onlyCode, at: rep.ranAt, by: rep.ranBy?.name ?? null, lib: rep.source?.code ?? null, report: `reconcile/${rfile.replace(/\.json$/, '')}` };
  } else scores.figmaCode = { value: null, reason: 'noReconcile' };

  // 3. Governança: tokens sem erro de validação (nome, $type, alias, contraste…).
  const metas = await readMetas(ROOT, cfg);
  const issues = validate(cfg, current, metas);
  const all = new Set(); for (const [file, json] of Object.entries(current)) for (const t of flatten(json, { file })) all.add(t.name);
  const bad = new Set(issues.filter((i) => i.level === 'error' && i.name).map((i) => i.name));
  scores.governance = { value: all.size ? (all.size - [...bad].filter((n) => all.has(n)).length) / all.size : null, tokens: all.size, withErrors: bad.size, errors: issues.filter((i) => i.level === 'error').length, warnings: issues.filter((i) => i.level === 'warning').length, ...(all.size ? {} : { reason: 'noTokens' }) };

  // 4. Contraste: pares texto × fundo dos componentes documentados, em todos os temas.
  let pass = 0, total = 0;
  if (metas.length) for (const { brand, mode } of allThemes(cfg)) {
    const map = resolveTheme(cfg, current, brand, mode);
    for (const meta of metas) for (const v of componentSpec(meta, map, cfg.prefix)) for (const st of v.states) for (const r of st.rows) if (r.contrast) { total++; if (r.contrast.pass) pass++; }
  }
  scores.contrast = total ? { value: pass / total, pass, total } : { value: null, reason: metas.length ? 'noContrastPairs' : 'noComponents' };

  // 5. Uso de tokens no código da lib: o diagnóstico de código mais recente.
  const cdir = path.join(ROOT, DIAG_DIR, 'code');
  const cfile = (await fs.readdir(cdir).catch(() => [])).filter((f) => f.endsWith('.json')).sort().reverse()[0];
  const code = cfile && JSON.parse(await fs.readFile(path.join(cdir, cfile), 'utf8').catch(() => 'null'));
  scores.codeAdoption = code?.summary?.tokenizedPct != null
    ? { value: code.summary.tokenizedPct / 100, at: code.ranAt, by: code.ranBy?.name ?? null, source: code.source?.name ?? null, hardcoded: code.summary.hardcoded ?? 0 }
    // rodou e não leu nenhum valor (pasta sem estilos, ou estilos num formato não suportado) ≠ nunca rodou
    : code?.summary ? { value: null, reason: 'noStylesRead', source: code.source?.name ?? null } : { value: null, reason: 'noCodeDiagnostic' };

  const measured = Object.values(scores).filter((x) => x.value != null);
  return { scores, overall: measured.length ? measured.reduce((n, x) => n + x.value, 0) / measured.length : null, measured: measured.length, of: Object.keys(scores).length };
}

// Mapa como está no Figma: as coleções da última leitura, com o nome e os modos de lá — mesmo que a estrutura
// esteja "errada". O grupo de cada coleção vem do mapeamento em dsp.config.json (nada é adivinhado pelo nome):
// primitivos/fundação → Fundação, semânticos → Tema, marca → Marca, componentes → Componentes.
// Coleção ignorada não aparece; coleção sem mapeamento aparece à parte. As setas são os alias reais entre coleções.
async function figmaMapOf(cfg, current, metas) {
  const read = await readFigmaRead();
  if (!read?.payload) return null;
  const p = read.payload;
  const ignored = new Set(cfg.figma.ignore ?? []);
  const cols = (p.collections ?? []).filter((c) => !ignored.has(c.name));
  // alias no payload aponta pelo nome da variable; o nome diz em que coleção ela está
  const home = new Map();
  for (const c of p.collections ?? []) for (const v of c.variables) if (!home.has(v.name)) home.set(v.name, c.name);
  const groupOf = (name) => {
    const m = cfg.figma.collections.find((c) => c.name === name);
    if (!m) return 'unmapped';
    const targets = Object.values(m.modes ?? {}).filter((x) => typeof x === 'string');
    const layers = targets.map((t) => layerOf(cfg, t.endsWith('/') ? `${t}x.json` : t));
    if (layers.includes('components')) return 'components';
    if (layers.includes('semantic')) return 'theme';
    if (layers.includes('brand')) return 'brand';
    if (layers.includes('primitives') || layers.includes('foundation')) return 'foundation';
    return 'other';
  };
  // Erros e avisos de validação por coleção (pela origem de cada token no Figma)
  const { origin } = figmaToTokens(cfg, current, p);
  const perCol = {};
  for (const i of validate(cfg, current, metas)) {
    const o = i.file && i.name && origin[`${i.file}::${i.name}`];
    if (!o) continue;
    perCol[o.collection] = perCol[o.collection] ?? { errors: 0, warnings: 0 };
    perCol[o.collection][i.level === 'error' ? 'errors' : 'warnings']++;
  }
  const edges = new Map();
  const collections = cols.map((c) => {
    let alias = 0, raw = 0, internal = 0;
    for (const v of c.variables) for (const val of Object.values(v.valuesByMode ?? {})) {
      if (val?.alias) {
        alias++;
        const to = home.get(val.alias);
        if (to === c.name) internal++;
        else if (to && !ignored.has(to)) edges.set(`${c.name}>${to}`, (edges.get(`${c.name}>${to}`) ?? 0) + 1);
      } else raw++;
    }
    const types = {};
    for (const v of c.variables) types[v.type] = (types[v.type] ?? 0) + 1;
    return { name: c.name, modes: c.modes, variables: c.variables.length, types, alias, raw, internal, group: groupOf(c.name), issues: perCol[c.name] ?? { errors: 0, warnings: 0 } };
  });
  return {
    at: read.at, fileName: p.fileName ?? null,
    collections,
    // from usa (aponta para) to: no desenho, a seta vai da base (to) para quem a usa (from)
    links: [...edges].map(([k, n]) => { const [from, to] = k.split('>'); return { from, to, aliases: n }; }),
  };
}

app.get('/api/overview', h(async (_, res) => {
  const cfg = await config();
  const current = await files();
  const themes = normalizeThemes(cfg);
  const count = (pred) => Object.entries(current).filter(([f]) => pred(layerOf(cfg, f))).reduce((n, [file, json]) => n + flatten(json, { file }).length, 0);
  const sharedLayers = ['primitives', 'foundation', 'semantic', 'components'].map((layer) => ({ layer, tokens: count((l) => l === layer) })).filter((l) => l.tokens);
  const sharedFiles = Object.keys(current).filter((f) => sharedLayers.some((l) => l.layer === layerOf(cfg, f)));
  const ctx = await gitContext();
  const nodes = await Promise.all(themes.map(async (t) => {
    const own = ownFiles(cfg, t.id).filter((f) => current[f]);
    const { chain, error } = themeChain(cfg, t.id);
    return { id: t.id, label: t.label ?? t.id, extends: t.extends ?? null, chain, error: error?.code ?? null, depth: chain.length - 1,
      overrides: own.reduce((n, file) => n + flatten(current[file], { file }).length, 0),
      modes: cfg.themes.modes.map((m) => ({ mode: m, own: Boolean(current[brandModeFile(cfg, t.id, m)]) })),
      last: await lastChange(ctx, own) };
  }));
  // Camadas na ordem em que um tema é montado (themeFiles): primitivos → fundação → marca → semânticos do modo
  // → ajustes de modo do tema → componentes. O último vence. Só os semânticos e os ajustes dependem do modo.
  const tokensIn = (list) => list.filter((f) => current[f]).reduce((n, file) => n + flatten(current[file], { file }).length, 0);
  const flow = {
    primitives: { tokens: count((l) => l === 'primitives') },
    brand: { tokens: tokensIn(themes.map((t) => brandFile(cfg, t.id))), themes: themes.length, derived: themes.filter((t) => t.extends).length },
    foundation: { tokens: count((l) => l === 'foundation') },
    semantic: cfg.themes.modes.map((m) => ({ mode: m, tokens: tokensIn([cfg.layers.semantic.replace('{mode}', m)]) })),
    brandMode: cfg.themes.modes.map((m) => {
      const own = themes.filter((t) => current[brandModeFile(cfg, t.id, m)]);
      return { mode: m, tokens: tokensIn(own.map((t) => brandModeFile(cfg, t.id, m))), themes: own.map((t) => t.id) };
    }),
    components: { tokens: count((l) => l === 'components') },
  };
  const [health, sharedLast, last] = await Promise.all([
    healthScores(cfg, current),
    lastChange(ctx, sharedFiles),
    lastChange(ctx, [cfg.tokensDir ?? 'tokens', 'dsp.config.json', DIAG_DIR]),
  ]);
  const figmaMap = await figmaMapOf(cfg, current, await readMetas(ROOT, cfg));
  const workspaceName = path.basename(ROOT);
  res.json({ workspaceName, figmaMap, shared: { layers: sharedLayers, modes: cfg.themes.modes, last: sharedLast }, flow, themes: nodes, default: cfg.themes.default, ...health, last });
}));

// ---------- Diagnóstico (só leitura) ----------
// O relatório fica versionado no workspace (diagnostics/<tipo>/<data>.json) com quem rodou e quando.
// O caminho da lib é da máquina de quem roda: fica no perfil local (.dsp), nunca no repositório.
const DIAG_DIR = 'diagnostics';
const expandTilde = (p) => String(p ?? '').trim().replace(/^~(?=\/|$)/, process.env.HOME ?? '~');

// ---------- Grids: base do espaçamento e grid de layout ----------
// A base é lida dos tokens de espaçamento (tema padrão) e da última leitura do Figma. Fica no dsp.config.json só quando alguém aplica.
async function gridState(cfg) {
  const tokens = [...resolveTheme(cfg, await files(), cfg.themes.default.brand, cfg.themes.default.mode).values()];
  const read = await readFigmaRead();
  const repoItems = spacingFromTokens(tokens);
  const figmaItems = read ? spacingFromFigma(read.payload) : [];
  const repo = analyzeGridBase(repoItems);
  const figma = read ? analyzeGridBase(figmaItems) : null;
  const all = analyzeGridBase([...repoItems, ...figmaItems]);
  const setting = cfg.diagnostics?.gridBase;
  const bps = breakpointsFrom(tokens, read?.payload);
  return {
    base: {
      setting: validGridBase(setting) ? setting : null,
      effective: effectiveGridBase(setting, all),
      all, repo, figma, figmaAt: read?.at ?? null,
      agree: figma && repo.total && figma.total ? repo.detected === figma.detected : null,
    },
    layout: { saved: cfg.layoutGrid ?? null, presets: { bootstrap: LAYOUT_PRESETS.bootstrap, ds: layoutFromBreakpoints(bps) }, breakpoints: bps },
  };
}
const writeConfig = async (cfg) => { delete cfg.author; await fs.writeFile(path.join(ROOT, 'dsp.config.json'), JSON.stringify(cfg, null, 2) + '\n'); };

app.get('/api/grid', h(async (_, res) => res.json(await gridState(await config()))));

// Aplicar (número) ou voltar ao automático (null): decisão do time, vai versionada no dsp.config.json
app.put('/api/grid/base', h(async (req, res) => {
  const cfg = await config();
  const base = req.body?.base ?? null;
  if (base !== null && !validGridBase(base)) throw dsError('DIAG_GRID_INVALID', { value: base }, { status: 400, message: 'Base do grid inválida' });
  const diagnostics = { ...(cfg.diagnostics ?? {}) };
  if (base === null) delete diagnostics.gridBase; else diagnostics.gridBase = base;
  cfg.diagnostics = diagnostics;
  await writeConfig(cfg);
  track('diagnostic', base === null ? 'gridBaseCleared' : 'gridBaseApplied', { base });
  res.json(await gridState(cfg));
}));

app.put('/api/grid/layout', h(async (req, res) => {
  const cfg = await config();
  const layout = req.body?.layout ?? null;
  if (layout !== null) {
    const errs = validateLayoutGrid(layout);
    if (errs.length) throw dsError('GRID_LAYOUT_INVALID', { fields: errs.join(', ') }, { status: 400, message: 'Grid de layout inválido' });
    cfg.layoutGrid = { preset: layout.preset ?? 'custom', breakpoints: layout.breakpoints.map(({ name, min, columns, gutter, margin, container }) => ({ name: name.trim(), min, columns, gutter, margin, container: container ?? null })) };
  } else delete cfg.layoutGrid;
  await writeConfig(cfg);
  track('diagnostic', 'layoutGridSaved', { preset: layout?.preset ?? null });
  res.json(await gridState(cfg));
}));

app.get('/api/diagnostics', h(async (_, res) => {
  const cfg = await config();
  const local = (await readProfile()).diagnostics?.[ROOT] ?? {};
  const reports = [];
  for (const kind of ['code', 'figma']) {
    const dir = path.join(ROOT, DIAG_DIR, kind);
    for (const f of (await fs.readdir(dir).catch(() => [])).filter((x) => x.endsWith('.json')).sort().reverse()) {
      try { const r = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8')); reports.push({ id: `${kind}/${f.replace(/\.json$/, '')}`, kind, ranAt: r.ranAt, ranBy: r.ranBy, source: r.source, summary: r.summary }); } catch {}
    }
  }
  const grid = await gridState(cfg);
  res.json({ settings: { gridBase: grid.base.effective.base, gridSource: grid.base.effective.source, deltaE: cfg.diagnostics?.deltaE ?? 2, codePath: local.codePath ?? '' }, reports });
}));

app.get('/api/diagnostics/:kind/:id', h(async (req, res) => {
  if (!['code', 'figma'].includes(req.params.kind) || !/^[\w.-]+$/.test(req.params.id)) throw dsError('DIAG_NOT_FOUND', {}, { status: 404, message: 'Relatório não encontrado' });
  const file = path.join(ROOT, DIAG_DIR, req.params.kind, `${req.params.id}.json`);
  res.json(JSON.parse(await fs.readFile(file, 'utf8').catch(() => { throw dsError('DIAG_NOT_FOUND', {}, { status: 404, message: 'Relatório não encontrado' }); })));
}));

app.post('/api/diagnostics/code', h(async (req, res) => {
  const cfg = await config();
  // base do grid: a aplicada no dsp.config.json; senão a identificada nos tokens/Figma; senão nenhuma (sem achados de grid)
  const gridBase = (await gridState(cfg)).base.effective.base;
  const raw = String(req.body?.path ?? '').trim();
  if (!raw) throw dsError('DIAG_PATH_REQUIRED', {}, { status: 400, message: 'Informe a pasta da lib' });
  const dir = path.resolve(ROOT, expandTilde(raw));
  const report = await diagnoseCode(dir, { gridBase, deltaE: cfg.diagnostics?.deltaE ?? 2 }).catch((e) => {
    throw e.code ? dsError(e.code, e.params ?? {}, { status: 400, message: e.message }) : e;
  });
  const author = (await readProfile()).author ?? {};
  const ranAt = new Date().toISOString();
  const out = { ...report, root: undefined, source: { path: homeTilde(dir), name: path.basename(dir) }, ranAt, ranBy: { name: author.name || null, email: author.email || null } };
  // Localizações relativas à lib; nada de caminho absoluto da máquina dentro do repositório.
  const id = ranAt.replace(/[:]/g, '-').replace(/\..+$/, '');
  await fs.mkdir(path.join(ROOT, DIAG_DIR, 'code'), { recursive: true });
  await fs.writeFile(path.join(ROOT, DIAG_DIR, 'code', `${id}.json`), JSON.stringify(out, null, 2) + '\n');
  // a base do grid não é mais gravada ao rodar: só quando alguém aplica (PUT /api/grid/base). O caminho é da máquina (perfil local).
  const prof = await readProfile();
  await fs.mkdir(path.dirname(PROFILE), { recursive: true });
  await fs.writeFile(PROFILE, JSON.stringify({ ...prof, diagnostics: { ...(prof.diagnostics ?? {}), [ROOT]: { codePath: raw } } }, null, 2));
  track('diagnostic', 'diagnosedCode', { name: path.basename(dir), findings: report.findings.length, read: report.coverage.read, files: report.coverage.files });
  res.json({ id: `code/${id}`, ...out });
}));

// ---------- Git / PR ----------
async function changeSummary() {
  const cfg = await config();
  const [info, now, metas, gov] = await Promise.all([repoInfo(ROOT), files(), readMetas(ROOT, cfg), governed()]);
  const before = info.isRepo && info.hasHead ? await tokenFilesAtHead(ROOT, cfg.tokensDir) : {};
  const diff = diffTokenFiles(before, now, cfg);
  const bump = suggestBump(diff);
  const issues = validate(cfg, now, metas);
  // Arquivos governados alterados (o que de fato entra no commit), além do diff semântico dos tokens
  const pending = (info.changed ?? []).map((c) => c.file.replace(/^"|"$/g, '').split(' -> ').pop())
    .filter((f) => gov.some((g) => f === g || f.startsWith(`${g.replace(/\/$/, '')}/`)));
  return { cfg, info, diff, bump, issues, pending, message: commitMessage(diff, { scope: cfg.tokensDir ?? 'tokens', files: pending }) };
}
function prBody({ diff, bump, issues }, extra = '') {
  const rows = diff.slice(0, 80).map((c) => `| ${c.kind} | \`${c.name}\` | ${c.layer} | ${c.before !== undefined ? `\`${c.before}\`` : ''} | ${c.after !== undefined ? `\`${c.after}\`` : ''} |`).join('\n');
  const errs = issues.filter((i) => i.level === 'error');
  return `${extra ? `${extra}\n\n` : ''}## Mudanças de tokens\n\nVersão sugerida: **${bump.bump}**\n\n| Tipo | Token | Camada | Antes | Depois |\n|---|---|---|---|---|\n${rows}\n\n## Governança\n\n${errs.length ? `⚠️ ${errs.length} erro(s) de validação:\n${errs.slice(0, 20).map((e) => `- ${e.message}`).join('\n')}` : '✅ Validação de tokens, aliases e contraste (WCAG 2.2 AA) sem erros.'}\n\n---\n_Aberto pelo DS Studio._`;
}
app.get('/api/git/status', h(async (_, res) => {
  const s = await changeSummary();
  res.json({ info: s.info, diff: s.diff, pending: s.pending, bump: s.bump, message: s.message, issues: s.issues, body: prBody(s), git: s.cfg.git, provider: getProvider(s.cfg.git).label, reviewName: getProvider(s.cfg.git).reviewName, hasToken: Boolean(await gitToken()) });
}));
app.get('/api/git/branch', h(async (req, res) => {
  const cfg = await config();
  res.json(await branchStatus(ROOT, await withAuth(cfg.git), await gitToken(), { fetch: req.query.fetch === '1' }));
}));
app.post('/api/git/sync', h(async (_, res) => {
  const cfg = await config();
  const st = await syncWithBase(ROOT, await withAuth(cfg.git), await gitToken(), (await readProfile()).author);
  track('git', 'synced', { ref: st.remoteBase, branch: st.branch });
  res.json(st);
}));
app.post('/api/git/start', h(async (req, res) => {
  const cfg = await config();
  const r = await startBranch(ROOT, await withAuth(cfg.git), await gitToken(), req.body?.title, (await readProfile()).author);
  track('git', 'branchStarted', { branch: r.branch, from: r.from });
  res.json(r);
}));
app.post('/api/git/pr', h(async (req, res) => {
  await generateDocs(ROOT); // docs/tokens.md e docs/components/*.md entram no mesmo commit
  const s = await changeSummary();
  const title = req.body?.title || s.message.split('\n')[0];
  const message = req.body?.message || s.message;
  const result = await createPullRequest(ROOT, {
    cfg: await withAuth(s.cfg.git), token: await gitToken(), title, message, paths: await governed(),
    body: prBody(s, req.body?.description), author: req.body?.author ?? (await readProfile()).author,
  });
  track('pr', result.updated ? 'prUpdated' : 'prOpened', { provider: result.provider, number: result.number, url: result.url });
  res.json(result);
}));

app.listen(PORT, '127.0.0.1', () => console.log(`DS Studio em http://localhost:${PORT} — workspace: ${ROOT ?? '(nenhum: escolha na plataforma)'}`));
