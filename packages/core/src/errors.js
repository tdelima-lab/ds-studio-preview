// Erros com código estável: o servidor manda { code, params } e a plataforma traduz (pt-BR / en).
// `message` fica em pt-BR como fallback para logs e para a CLI.
export class DSError extends Error {
  constructor(code, params = {}, { status = 400, message } = {}) {
    super(message ?? code);
    this.code = code;
    this.params = params;
    this.status = status;
  }
}
export const dsError = (code, params, opts) => new DSError(code, params, opts);

/** Classifica a resposta de erro de um provedor (GitHub, Gitea, GitLab) num código traduzível. */
export function providerError({ provider, status, message = '', step = 'api', base, branch, errors = [] }) {
  const m = String(message);
  if (status === 401) return dsError('TOKEN_INVALID', { provider }, { status: 401, message: `${provider}: token inválido ou expirado` });
  if (status === 403 && /not accessible by (personal access|integration) token|privilege scopes|scope/i.test(m))
    return dsError(step === 'pr' ? 'TOKEN_NO_PR_PERMISSION' : 'TOKEN_NO_PERMISSION', { provider }, { status: 403, message: `${provider}: token sem permissão (${m})` });
  if (status === 403) return dsError('TOKEN_FORBIDDEN', { provider, detail: m }, { status: 403, message: `${provider} 403: ${m}` });
  if (status === 404) return dsError('REPO_NOT_FOUND', { provider }, { status: 404, message: `${provider}: repositório não encontrado` });
  if (status === 422 && /no commits between/i.test(m)) return dsError('PR_NO_COMMITS', { provider, base, branch }, { status: 422, message: m });
  if (status === 422 && /already exists/i.test(m)) return dsError('PR_ALREADY_EXISTS', { provider, branch }, { status: 422, message: m });
  if (status === 422 && errors.some((e) => e.field === 'base')) return dsError('PR_BASE_MISSING', { provider, base }, { status: 422, message: m });
  if (status === 422 && errors.some((e) => e.field === 'head')) return dsError('PR_HEAD_MISSING', { provider, branch }, { status: 422, message: m });
  if (status === 422) return dsError('PR_INVALID', { provider, detail: m }, { status: 422, message: m });
  // Bitbucket responde 400 para PR inválido
  if (status === 400 && /no changes to be pulled|there are no changes/i.test(m)) return dsError('PR_NO_COMMITS', { provider, base, branch }, { status: 400, message: m });
  if (status === 400 && /destination/i.test(m) && /not (be )?found|does not exist|invalid/i.test(m)) return dsError('PR_BASE_MISSING', { provider, base }, { status: 400, message: m });
  if (status === 400 && /source/i.test(m) && /not (be )?found|does not exist/i.test(m)) return dsError('PR_HEAD_MISSING', { provider, branch }, { status: 400, message: m });
  if (status === 400 && step === 'pr') return dsError('PR_INVALID', { provider, detail: m }, { status: 400, message: m });
  return dsError('PROVIDER_ERROR', { provider, status, detail: m }, { status: 502, message: `${provider} respondeu ${status}: ${m}` });
}

/** Classifica falhas do git (push/fetch/rebase) pelo stderr. */
export function gitError(command, stderr) {
  const s = String(stderr);
  if (/without [`']?workflow[`']? scope/i.test(s)) return dsError('TOKEN_NO_WORKFLOW_SCOPE', {}, { status: 403, message: s });
  if (/Write access to repository not granted|permission to .* denied|error: 403|returned error: 403/i.test(s)) return dsError('TOKEN_NO_CONTENTS_WRITE', {}, { status: 403, message: s });
  if (/Authentication failed|Invalid username or token|returned error: 401/i.test(s)) return dsError('TOKEN_INVALID', { provider: 'git' }, { status: 401, message: s });
  if (/Repository not found|returned error: 404/i.test(s)) return dsError('REPO_NOT_FOUND', { provider: 'git' }, { status: 404, message: s });
  if (/Could not resolve host|unable to access/i.test(s)) return dsError('NETWORK', { detail: s.split('\n')[0] }, { status: 502, message: s });
  if (/\[rejected\].*\(fetch first\)|non-fast-forward/i.test(s)) return dsError('PUSH_REJECTED_BEHIND', {}, { status: 409, message: s });
  return dsError('GIT_FAILED', { command, detail: s.trim().split('\n').slice(-2).join(' ') }, { status: 500, message: `git ${command}: ${s.trim()}` });
}
