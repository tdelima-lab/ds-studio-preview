// Resultado do teste de acesso ao provedor git (/api/git/check) → o que falta, em texto. Usado em Configurações e no Pull request.
const BY_REASON = {
  Incompleto: 'check.incomplete',
  BB_EMAIL_REQUIRED: 'check.bbEmail',
  'HTTP 401': 'check.http401',
  'HTTP 403': 'check.http403',
  'HTTP 404': 'check.http404',
};

/** @returns {{ key: string, params?: object } | null} null = acesso ok (ou ainda não testado) */
export function accessProblem(check) {
  if (!check) return null;
  if (!check.ok) return BY_REASON[check.reason] ? { key: BY_REASON[check.reason] } : { key: 'check.failed', params: { reason: check.reason ?? '—' } };
  return check.canPush === false ? { key: 'check.noWrite' } : null;
}
