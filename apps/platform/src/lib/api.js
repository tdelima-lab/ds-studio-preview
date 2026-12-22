export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw Object.assign(new Error(data?.error ?? `HTTP ${res.status}`), { data });
  return data;
}

/** Tokens resolvidos → objeto de estilo com CSS custom properties (preview ao vivo, sem build). */
export function themeStyle(tokens = []) {
  const style = {};
  for (const t of tokens) if (t.resolved != null) style[t.cssVar] = String(t.resolved);
  return style;
}
export const isColor = (v) => typeof v === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v);
export const timeAgo = (iso) => {
  if (!iso) return '—';
  const s = Math.round((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return `${s}s atrás`;
  if (s < 3600) return `${Math.round(s / 60)} min atrás`;
  return new Date(iso).toLocaleString('pt-BR');
};
