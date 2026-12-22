// Git + provedor (GitHub, Gitea, GitLab). O token nunca é gravado em remote nem logado.
import { getProvider } from './providers.js';
import { dsError, providerError, gitError } from '../../../packages/core/src/errors.js';
import { execFile, spawn } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { promisify } from 'node:util';
const run = promisify(execFile);

export async function git(root, args, { allowFail = false } = {}) {
  try {
    const { stdout } = await run('git', args, { cwd: root, maxBuffer: 20 * 1024 * 1024 });
    return stdout.trimEnd();
  } catch (e) {
    if (allowFail) return null;
    const msg = (e.stderr || e.message).replace(/\/\/[^@\s]+@/g, '//***@');
    throw gitError(args.find((a) => !a.startsWith('-') && !a.includes('=')) ?? args[0], msg);
  }
}

// Abrir um processo do git é o que custa (sobretudo no macOS): poucas chamadas, e as independentes em paralelo.
export async function repoInfo(root) {
  const where = await git(root, ['rev-parse', '--is-inside-work-tree', '--show-toplevel'], { allowFail: true });
  const [inside, top] = (where ?? '').split('\n');
  if (inside !== 'true') return { isRepo: false };
  // O workspace precisa ser a RAIZ do próprio repositório. Se o git encontrou um repositório acima
  // (ex.: a pasta do design system dentro de outra pasta versionada), nenhuma operação de git é segura.
  const real = (p) => realpath(p).catch(() => p);
  if (top && (await real(top)) !== (await real(root))) return { isRepo: false, nestedIn: top };
  const [branch, status, remotes, conf] = await Promise.all([
    git(root, ['rev-parse', '--abbrev-ref', 'HEAD'], { allowFail: true }), // falha (null) enquanto não há commits
    git(root, ['status', '--porcelain', '--untracked-files=all']),
    git(root, ['remote', '-v'], { allowFail: true }),
    git(root, ['config', '--get-regexp', '^user\\.(name|email)$'], { allowFail: true }),
  ]);
  const changed = (status || '').split('\n').filter(Boolean).map((l) => ({ code: l.slice(0, 2).trim(), file: l.slice(3) }));
  const user = { name: null, email: null };
  for (const l of (conf || '').split('\n')) { // a última linha vence (repositório por cima do global), como no git
    const m = /^user\.(name|email) ?(.*)$/.exec(l);
    if (m) user[m[1]] = m[2];
  }
  return { isRepo: true, branch, hasHead: branch != null, changed, remotes: (remotes || '').replace(/\/\/[^@\s]+@/g, '//***@'), user };
}

export async function assertOwnRepo(root) {
  const info = await repoInfo(root);
  if (info.nestedIn) throw dsError('WORKSPACE_NESTED_REPO', { path: root, parent: info.nestedIn }, { status: 409, message: `${root} está dentro do repositório ${info.nestedIn}; rode git init na pasta do design system.` });
}

/** Lê vários blobs num processo só (git cat-file --batch). Devolve os textos na ordem pedida; null para o que faltar. */
function readBlobs(root, shas) {
  return new Promise((resolve, reject) => {
    const p = spawn('git', ['cat-file', '--batch'], { cwd: root, stdio: ['pipe', 'pipe', 'ignore'] });
    const chunks = [];
    p.stdout.on('data', (c) => chunks.push(c));
    p.stdin.on('error', () => {}); // o processo pode fechar antes de ler tudo; o 'close' decide
    p.on('error', reject);
    p.on('close', () => {
      const buf = Buffer.concat(chunks);
      let at = 0;
      resolve(shas.map(() => {
        const eol = buf.indexOf(10, at);
        if (eol < 0) return null;
        const size = /^\S+ blob (\d+)$/.exec(buf.toString('utf8', at, eol))?.[1]; // "<sha> blob <bytes>" ou "<sha> missing"
        at = eol + 1;
        if (size === undefined) return null;
        const text = buf.toString('utf8', at, at + Number(size));
        at += Number(size) + 1;
        return text;
      }));
    });
    p.stdin.end(shas.map((s) => `${s}\n`).join(''));
  });
}

/** Conteúdo dos arquivos de tokens no HEAD (para diff semântico). Os blobs só são relidos quando a árvore muda. */
let headCache = { key: null, blobs: [] };
export async function tokenFilesAtHead(root, dir = 'tokens') {
  const tree = await git(root, ['ls-tree', '-r', '-z', 'HEAD', `${dir}/`], { allowFail: true });
  const list = (tree || '').split('\0').map((l) => /^\d+ blob (\S+)\t([^]+)$/.exec(l)).filter((m) => m?.[2].endsWith('.json'));
  if (!list.length) return {};
  const key = `${root}\0${tree}`;
  let { blobs } = headCache;
  if (headCache.key !== key) { blobs = await readBlobs(root, list.map((m) => m[1])); headCache = { key, blobs }; }
  const out = {};
  list.forEach((m, i) => { try { if (blobs[i] != null) out[m[2]] = JSON.parse(blobs[i]); } catch {} });
  return out;
}

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export function branchName(prefix, title) {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  return `${prefix}${slug(title.replace(/^\w+(\([^)]*\))?!?:\s*/, '')) || 'ajustes'}-${stamp}`;
}

function remoteUrl(cfg, token) {
  const p = getProvider(cfg);
  const u = new URL(`${(cfg.baseUrl || p.defaultUrl).replace(/\/$/, '')}/${cfg.owner}/${cfg.repo}.git`);
  if (token) { u.username = typeof p.pushUser === 'function' ? p.pushUser(cfg) : p.pushUser; u.password = token; }
  return u.toString();
}

const authorArgs = (author) => (author?.name ? ['-c', `user.name=${author.name}`, '-c', `user.email=${author.email || 'designer@ds.local'}`] : []);

// pushVia "token" (padrão): URL https com o token só na linha de comando.
// pushVia "remote": usa o remote já configurado (ex.: SSH) com as credenciais da máquina.
function remoteTarget(cfg, token) {
  return cfg.pushVia === 'remote' || !token ? (cfg.remote || 'origin') : remoteUrl(cfg, token);
}

/** Atualiza refs/remotes/<remote>/<base> a partir do provedor. Retorna false se não conseguir (offline, sem remote). */
export async function fetchBase(root, cfg, token) {
  const remote = cfg.remote || 'origin';
  const base = cfg.baseBranch || 'main';
  const out = await git(root, ['fetch', '--quiet', remoteTarget(cfg, token), `+refs/heads/${base}:refs/remotes/${remote}/${base}`], { allowFail: true });
  return out !== null;
}

/** Onde a branch atual está em relação à base remota. */
export async function branchStatus(root, cfg, token, { fetch: doFetch = false } = {}) {
  const info = await repoInfo(root);
  if (!info.isRepo || !info.hasHead) return { isRepo: info.isRepo, hasHead: info.hasHead, nestedIn: info.nestedIn };
  const remote = cfg.remote || 'origin';
  const base = cfg.baseBranch || 'main';
  const fetched = doFetch ? await fetchBase(root, cfg, token) : null;
  const ref = `${remote}/${base}`;
  const hasRemoteBase = (await git(root, ['rev-parse', '--verify', '--quiet', `refs/remotes/${ref}`], { allowFail: true })) != null;
  let ahead = 0, behind = 0;
  if (hasRemoteBase) {
    const lr = await git(root, ['rev-list', '--left-right', '--count', `${ref}...HEAD`], { allowFail: true });
    if (lr) [behind, ahead] = lr.split(/\s+/).map(Number);
  }
  return {
    isRepo: true, hasHead: true, branch: info.branch, base, remoteBase: ref, hasRemoteBase, fetched,
    onBase: info.branch === base, ahead, behind, dirty: info.changed.length, changed: info.changed,
    prefix: cfg.branchPrefix ?? 'ds/',
  };
}

/** git pull --rebase da base na branch atual, guardando alterações locais (autostash). Conflito → aborta e lista. */
export async function syncWithBase(root, cfg, token, author) {
  await assertOwnRepo(root);
  if (!(await fetchBase(root, cfg, token))) throw dsError('FETCH_BASE_FAILED', { base: cfg.baseBranch || 'main' }, { status: 502, message: 'Não consegui buscar a base no remoto.' });
  const ref = `${cfg.remote || 'origin'}/${cfg.baseBranch || 'main'}`;
  const out = await git(root, [...authorArgs(author), '-c', 'rebase.autoStash=true', 'rebase', ref], { allowFail: true });
  if (out === null) {
    const conflicts = ((await git(root, ['diff', '--name-only', '--diff-filter=U'], { allowFail: true })) || '').split('\n').filter(Boolean);
    await git(root, ['rebase', '--abort'], { allowFail: true });
    throw dsError('REBASE_CONFLICT', { ref, files: conflicts.join(', ') || '—' }, { status: 409, message: `Conflito ao atualizar com ${ref}: ${conflicts.join(', ')}` });
  }
  return branchStatus(root, cfg, token);
}

/** Inicia uma branch de trabalho a partir da base remota atualizada, levando junto o que estiver sem commit. */
export async function startBranch(root, cfg, token, title, author) {
  await assertOwnRepo(root);
  const info = await repoInfo(root);
  if (!info.isRepo || !info.hasHead) throw dsError('NOT_A_REPO', {}, { status: 400, message: 'A pasta do DS não é um repositório git com commits.' });
  const fetched = await fetchBase(root, cfg, token);
  const ref = fetched ? `${cfg.remote || 'origin'}/${cfg.baseBranch || 'main'}` : (cfg.baseBranch || 'main');
  const branch = branchName(cfg.branchPrefix ?? 'ds/', title || 'ajustes');
  const dirty = info.changed.length > 0;
  if (dirty) await git(root, [...authorArgs(author), 'stash', 'push', '-u', '-m', `ds-studio: ${branch}`]);
  await git(root, ['checkout', '-b', branch, ref]);
  if (dirty) {
    const popped = await git(root, ['stash', 'pop'], { allowFail: true });
    if (popped === null) throw dsError('STASH_CONFLICT', { branch }, { status: 409, message: `Branch ${branch} criada; alterações locais conflitaram (git stash list).` });
  }
  return { branch, from: ref, fetched, carried: info.changed.length };
}

async function findOpenPr(cfg, token, branch) {
  const provider = getProvider(cfg);
  try {
    const query = provider.openPrQuery
      ? provider.openPrQuery(cfg, branch)
      : `?state=open${cfg.provider === 'gitlab' ? `&source_branch=${encodeURIComponent(branch)}` : cfg.provider === 'gitea' ? '' : `&head=${encodeURIComponent(`${cfg.owner}:${branch}`)}`}`;
    const r = await fetch(`${provider.api(cfg)}${provider.prPath(cfg)}${query}`, { headers: provider.headers(token, cfg) });
    if (!r.ok) return null;
    const json = await r.json();
    const list = Array.isArray(json) ? json : json.values ?? [];
    const hit = list.find((p) => (p.head?.ref ?? p.source_branch ?? p.source?.branch?.name) === branch);
    return hit ? provider.parsePr(hit) : null;
  } catch { return null; }
}

/**
 * Cria branch, commita os caminhos governados, faz push e abre o PR/MR no provedor configurado.
 * Passos registrados em `log` para a UI mostrar a linha do tempo.
 */
export async function createPullRequest(root, { cfg, token, title, body, message, paths, author }) {
  const log = [];
  // code + params: a UI traduz (PT/EN); detail fica como texto de apoio para logs/CLI.
  const step = (s, code, params = {}, detail) => log.push({ at: new Date().toISOString(), step: s, code, params, detail });
  const provider = getProvider(cfg);
  if (!cfg.owner || !cfg.repo) throw dsError('REPO_NOT_CONFIGURED', { provider: provider.label }, { status: 400, message: `Configure owner e repositório do ${provider.label}.` });
  if (!token) throw dsError('TOKEN_MISSING', { provider: provider.label }, { status: 400, message: `Token do ${provider.label} não configurado.` });

  await assertOwnRepo(root);
  const info = await repoInfo(root);
  if (!info.isRepo) throw dsError('NOT_A_REPO', {}, { status: 400, message: 'A pasta do DS não é um repositório git.' });
  const base = cfg.baseBranch || 'main';
  // Já numa branch de trabalho? Commita nela. Na base? Cria a branch agora (fluxo antigo, ainda suportado).
  const createdHere = info.branch === base;
  const branch = createdHere ? branchName(cfg.branchPrefix ?? 'ds/', title) : info.branch;
  if (createdHere) await git(root, ['checkout', '-b', branch]);
  step('branch', createdHere ? 'branchCreated' : 'branchCurrent', { branch, base });

  await git(root, ['add', '--', ...paths]);
  const staged = await git(root, ['diff', '--cached', '--name-only']);
  const ahead = createdHere ? '' : await git(root, ['rev-list', '--count', `${cfg.remote || 'origin'}/${base}..HEAD`], { allowFail: true });
  if (!staged && !(Number(ahead) > 0)) {
    if (createdHere) { await git(root, ['checkout', '-']); await git(root, ['branch', '-D', branch], { allowFail: true }); }
    throw dsError('NOTHING_TO_COMMIT', {}, { status: 400, message: 'Nada para commitar nos caminhos governados.' });
  }
  let sha = await git(root, ['rev-parse', '--short', 'HEAD']);
  if (staged) {
    step('add', 'added', { n: staged.split('\n').length, files: staged.split('\n').join(', ') });
    await git(root, [...authorArgs(author), 'commit', '-m', message]);
    sha = await git(root, ['rev-parse', '--short', 'HEAD']);
    step('commit', 'committed', { sha });
  }

  await git(root, ['push', remoteTarget(cfg, token), `HEAD:refs/heads/${branch}`]);
  step('push', 'pushed', { target: `${cfg.owner}/${cfg.repo}:${branch}` });

  // PR já aberto para esta branch? O push acima já atualizou; só devolve o link.
  const existing = await findOpenPr(cfg, token, branch);
  if (existing) { step('pull-request', 'prUpdated', { url: existing.url }); return { branch, sha, ...existing, updated: true, provider: provider.label, log }; }

  const res = await fetch(`${provider.api(cfg)}${provider.prPath(cfg)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...provider.headers(token, cfg) },
    body: JSON.stringify(provider.prBody({ title, body, head: branch, base })),
  });
  const raw = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Commit e push já feitos: repetir a ação só abre o PR.
    step('pull-request', 'prFailed', { status: res.status });
    // GitHub/Gitea mandam o motivo real em errors[] ("Validation Failed" sozinho não diz nada).
    const details = (raw.errors ?? []).map((e) => e.message ?? [e.field, e.code].filter(Boolean).join(' ')).filter(Boolean);
    const message = provider.errorMessage ? provider.errorMessage(raw) : [raw.message ?? raw.error, ...details].filter(Boolean).join(' — ');
    throw Object.assign(providerError({ provider: provider.label, status: res.status, message, step: 'pr', base, branch, errors: raw.errors }), { log, branch, sha, pushed: true });
  }
  const pr = provider.parsePr(raw);
  step('pull-request', 'prOpened', { url: pr.url });
  return { branch, sha, url: pr.url, number: pr.number, provider: provider.label, log };
}

export async function checkProvider(cfg, token, root) {
  const provider = getProvider(cfg);
  if (!cfg.owner || !cfg.repo || !token) return { ok: false, reason: 'Incompleto', provider: provider.label };
  if (provider.needsEmail?.(cfg)) return { ok: false, reason: 'BB_EMAIL_REQUIRED', provider: provider.label };
  let repo;
  try {
    const r = await fetch(`${provider.api(cfg)}${provider.repoPath(cfg)}`, { headers: provider.headers(token, cfg) });
    if (!r.ok) return { ok: false, reason: `HTTP ${r.status}`, provider: provider.label };
    repo = { ok: true, provider: provider.label, ...provider.parseRepo(await r.json()) };
  } catch (e) { return { ok: false, reason: e.message, provider: provider.label }; }
  // A API diz o que a CONTA pode fazer; tokens fine-grained podem ter menos. Só um push de verdade prova a escrita:
  // --dry-run negocia o receive-pack (exige escrita) sem enviar nada.
  if (root && cfg.pushVia !== 'remote') {
    const head = await git(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], { allowFail: true });
    if (head) {
      const out = await git(root, ['push', '--dry-run', '--quiet', remoteUrl(cfg, token), 'HEAD:refs/heads/ds-studio/check-write'], { allowFail: true });
      repo.canPush = out !== null;
      repo.pushChecked = true;
      if (!repo.canPush) repo.reason = 'Token sem escrita (Contents: Read and write)';
    }
  }
  return repo;
}
