// Provedores de git. Cada um sabe: URL de push com token, checar o repositório e abrir o PR/MR.
// Para adicionar outro (Bitbucket, Azure DevOps…), implemente o mesmo contrato.
const trim = (u) => String(u || '').replace(/\/$/, '');

export const PROVIDERS = {
  github: {
    label: 'GitHub',
    defaultUrl: 'https://github.com',
    tokenHint: 'GitHub → Settings → Developer settings → Fine-grained token com Contents e Pull requests (read/write) no repositório.',
    reviewName: 'pull request',
    // github.com usa api.github.com; GitHub Enterprise Server usa <host>/api/v3
    api: (c) => (/^https:\/\/github\.com$/i.test(trim(c.baseUrl)) || !c.baseUrl ? 'https://api.github.com' : `${trim(c.baseUrl)}/api/v3`),
    headers: (t) => ({ Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }),
    pushUser: 'x-access-token',
    repoPath: (c) => `/repos/${c.owner}/${c.repo}`,
    parseRepo: (j) => ({ fullName: j.full_name, defaultBranch: j.default_branch, canPush: j.permissions?.push }),
    prPath: (c) => `/repos/${c.owner}/${c.repo}/pulls`,
    prBody: ({ title, body, head, base }) => ({ title, body, head, base }),
    parsePr: (j) => ({ url: j.html_url, number: j.number }),
  },
  gitea: {
    label: 'Gitea / Forgejo',
    defaultUrl: 'https://gitea.com',
    tokenHint: 'Gitea → Configurações → Aplicações → Gerar token (repository: read/write).',
    reviewName: 'pull request',
    api: (c) => `${trim(c.baseUrl)}/api/v1`,
    headers: (t) => ({ Authorization: `token ${t}` }),
    pushUser: 'ds-studio',
    repoPath: (c) => `/repos/${c.owner}/${c.repo}`,
    parseRepo: (j) => ({ fullName: j.full_name, defaultBranch: j.default_branch, canPush: j.permissions?.push }),
    prPath: (c) => `/repos/${c.owner}/${c.repo}/pulls`,
    prBody: ({ title, body, head, base }) => ({ title, body, head, base }),
    parsePr: (j) => ({ url: j.html_url, number: j.number }),
  },
  bitbucket: {
    label: 'Bitbucket',
    defaultUrl: 'https://bitbucket.org',
    tokenHint: 'id.atlassian.com → Security → Create API token with scopes → app Bitbucket. Escopos: repositório (read e write) e pull requests (read e write). No campo Owner, use o workspace do Bitbucket.',
    reviewName: 'pull request',
    ownerLabel: 'Workspace',
    // Bitbucket Cloud. Data Center usa outra API (/rest/api/1.0) e ainda não é suportado.
    api: () => process.env.BITBUCKET_API_URL || 'https://api.bitbucket.org/2.0', // variável só para testes/proxy
    // Dois tipos de token (docs da Atlassian, 2025):
    //  - API token da conta (padrão): REST com Basic e-mail Atlassian + token; git com x-bitbucket-api-token-auth.
    //  - Access token de repositório/projeto/workspace: REST com Bearer; git com x-token-auth.
    // Bearer com API token de conta dá 401 — foi o que o teste contra o mock não pegava.
    headers: (t, c) => ({
      Accept: 'application/json',
      Authorization: c?.auth?.kind === 'access' || !c?.auth?.email
        ? `Bearer ${t}`
        : `Basic ${Buffer.from(`${c.auth.email}:${t}`).toString('base64')}`,
    }),
    pushUser: (c) => (c?.auth?.kind === 'access' ? 'x-token-auth' : 'x-bitbucket-api-token-auth'),
    needsEmail: (c) => c?.auth?.kind !== 'access' && !c?.auth?.email,
    repoPath: (c) => `/repositories/${c.owner}/${c.repo}`,
    // A API não informa permissão de escrita do token: o teste de conexão prova com push --dry-run.
    parseRepo: (j) => ({ fullName: j.full_name, defaultBranch: j.mainbranch?.name }),
    prPath: (c) => `/repositories/${c.owner}/${c.repo}/pullrequests`,
    prBody: ({ title, body, head, base }) => ({ title, description: body, source: { branch: { name: head } }, destination: { branch: { name: base } }, close_source_branch: true }),
    parsePr: (j) => ({ url: j.links?.html?.href, number: j.id }),
    // PR aberto para a branch (a resposta é paginada em { values: [] })
    openPrQuery: (c, branch) => `?q=${encodeURIComponent(`source.branch.name="${branch}" AND state="OPEN"`)}`,
    // Erros vêm como { type: 'error', error: { message, detail, fields } }
    errorMessage: (raw) => [raw.error?.message, raw.error?.detail, raw.error?.fields && JSON.stringify(raw.error.fields)].filter(Boolean).join(' — '),
  },
  gitlab: {
    label: 'GitLab',
    defaultUrl: 'https://gitlab.com',
    tokenHint: 'GitLab → Preferences → Access tokens (escopos api e write_repository).',
    reviewName: 'merge request',
    api: (c) => `${trim(c.baseUrl)}/api/v4`,
    headers: (t) => ({ 'PRIVATE-TOKEN': t }),
    pushUser: 'oauth2',
    repoPath: (c) => `/projects/${encodeURIComponent(`${c.owner}/${c.repo}`)}`,
    parseRepo: (j) => ({ fullName: j.path_with_namespace, defaultBranch: j.default_branch, canPush: (j.permissions?.project_access?.access_level ?? j.permissions?.group_access?.access_level ?? 0) >= 30 }),
    prPath: (c) => `/projects/${encodeURIComponent(`${c.owner}/${c.repo}`)}/merge_requests`,
    prBody: ({ title, body, head, base }) => ({ title, description: body, source_branch: head, target_branch: base, remove_source_branch: true }),
    parsePr: (j) => ({ url: j.web_url, number: j.iid }),
  },
};

export const getProvider = (cfg) => PROVIDERS[cfg.provider] ?? PROVIDERS.github;

export function publicProviders() {
  return Object.fromEntries(Object.entries(PROVIDERS).map(([id, p]) => [id, { label: p.label, defaultUrl: p.defaultUrl, tokenHint: p.tokenHint, reviewName: p.reviewName, ownerLabel: p.ownerLabel ?? 'Owner / organização' }]));
}
