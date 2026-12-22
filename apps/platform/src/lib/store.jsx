import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { messages, format } from './messages.js';

const Ctx = createContext(null);
export const useStudio = () => useContext(Ctx);

export function StudioProvider({ children }) {
  const [config, setConfig] = useState(null);
  const [brand, setBrand] = useState(null);
  const [mode, setMode] = useState(null);
  const [theme, setTheme] = useState([]);
  const [version, setVersion] = useState(0); // incrementa a cada edição para refazer as consultas
  const [toasts, setToasts] = useState([]);
  const [figma, setFigma] = useState({ connected: false });
  const [error, setError] = useState(null);
  const [noWorkspace, setNoWorkspace] = useState(false);
  const [componentsReady, setComponentsReady] = useState(false);
  // Modo de acessibilidade (preferência da pessoa, no navegador): fontes maiores, mais contraste, sem animação, tooltips nativos
  const [a11y, setA11y] = useState(() => { try { return localStorage.getItem('dss-a11y') === 'on'; } catch { return false; } });
  useEffect(() => {
    if (a11y) document.documentElement.dataset.a11y = 'on'; else delete document.documentElement.dataset.a11y;
    try { localStorage.setItem('dss-a11y', a11y ? 'on' : 'off'); } catch {}
  }, [a11y]);
  const [componentCount, setComponentCount] = useState(undefined); // undefined = carregando; 0 = o DS não tem componentes
  const [branch, setBranch] = useState(null);
  const [lang, setLangState] = useState(() => {
    try { return localStorage.getItem('dss-lang') || (navigator.language?.startsWith('pt') ? 'pt-BR' : 'en'); } catch { return 'pt-BR'; }
  });
  const setLang = useCallback((l) => { setLangState(l); try { localStorage.setItem('dss-lang', l); } catch {} document.documentElement.lang = l; }, []);
  const t = useCallback((key, params) => format(messages[lang]?.[key] ?? messages['pt-BR'][key] ?? key, params), [lang]);
  /** "há 30s", "há 4 min" ou data/hora no formato do idioma */
  const ago = useCallback((iso) => {
    if (!iso) return '—';
    const sec = Math.round((Date.now() - new Date(iso)) / 1000);
    if (sec < 60) return format(messages[lang]['time.seconds'], { n: sec });
    if (sec < 3600) return format(messages[lang]['time.minutes'], { n: Math.round(sec / 60) });
    return new Date(iso).toLocaleString(lang);
  }, [lang]);
  /** Atividade do servidor: código + params traduzidos; sem código, o texto original */
  const activityText = useCallback((a) => (a.code && messages[lang][`activity.${a.code}`] ? format(messages[lang][`activity.${a.code}`], a.params ?? {}) : a.detail), [lang]);
  /** Problema de validação do core: regra + params traduzidos; sem tradução, a mensagem original */
  const issueText = useCallback((i) => (i.rule && i.params && messages[lang][`issue.${i.rule}`] ? format(messages[lang][`issue.${i.rule}`], i.params) : i.message), [lang]);
  /** Erro de resolução de um token (alias quebrado/circular) */
  const tokenError = useCallback((tk) => (tk.errorCode && messages[lang][`tokenError.${tk.errorCode}`] ? format(messages[lang][`tokenError.${tk.errorCode}`], tk.errorParams ?? {}) : tk.error), [lang]);
  /** Texto do erro no idioma atual: usa o código do servidor; sem código, a mensagem original. */
  const errText = useCallback((e) => {
    const code = e?.data?.code ?? e?.code;
    const key = code && `error.${code}`;
    return key && (messages[lang]?.[key] || messages['pt-BR'][key]) ? format(messages[lang]?.[key] ?? messages['pt-BR'][key], e?.data?.params ?? e?.params ?? {}) : (e?.message ?? String(e));
  }, [lang]);

  const toast = useCallback((title, description, kind = 'default') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, title, description, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const reloadConfig = useCallback(() => api('/api/config').then((c) => {
    setConfig(c);
    setBrand((b) => b ?? c.themes.default.brand);
    setMode((m) => m ?? c.themes.default.mode);
    setError(null); setNoWorkspace(false);
  }).catch((e) => { if (e.data?.code === 'NO_WORKSPACE') setNoWorkspace(true); else setError(e); }), []);

  // Quantos componentes o DS tem: com 0, o item de menu e a etapa da Visão geral ficam desabilitados.
  useEffect(() => {
    if (!config) return;
    api('/api/components').then((r) => setComponentCount(Array.isArray(r) ? r.length : 0)).catch(() => setComponentCount(0));
  }, [config, version]);

  // Os Web Components vêm do workspace (repositório do design system), não da ferramenta.
  useEffect(() => {
    if (!config || componentsReady) return;
    import(/* @vite-ignore */ `/ws/components/index.js?v=${Date.now()}`)
      .then(() => setComponentsReady(true))
      .catch((e) => { console.warn('Componentes do workspace não carregaram', e); setComponentsReady(true); });
  }, [config, componentsReady]);

  useEffect(() => { reloadConfig(); }, [reloadConfig]);
  useEffect(() => {
    if (!brand || !mode) return;
    api(`/api/theme?brand=${brand}&mode=${mode}`).then((r) => setTheme(r.tokens)).catch(setError);
  }, [brand, mode, version]);
  useEffect(() => {
    const poll = () => api('/api/figma/status').then(setFigma).catch(() => setFigma({ connected: false, offline: true }));
    poll();
    const t = setInterval(poll, 2500);
    return () => clearInterval(t);
  }, []);

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  // Estado da branch: local a cada mudança; consulta o remoto (fetch) ao abrir e a cada 2 min.
  const refreshBranch = useCallback((remote = false) => api(`/api/git/branch${remote ? '?fetch=1' : ''}`).then(setBranch).catch(() => setBranch(null)), []);
  useEffect(() => { if (config) refreshBranch(false); }, [config, version, refreshBranch]);
  useEffect(() => {
    if (!config) return;
    refreshBranch(true);
    const t = setInterval(() => refreshBranch(true), 120000);
    return () => clearInterval(t);
  }, [config?.workspace?.path, refreshBranch]); // eslint-disable-line
  const value = useMemo(() => ({ lang, setLang, t, errText, ago, activityText, issueText, tokenError, config, noWorkspace, componentsReady, componentCount, a11y, setA11y, branch, refreshBranch, reloadConfig, brand, setBrand, mode, setMode, theme, version, bump, toast, toasts, figma, error }),
    [lang, setLang, t, errText, ago, activityText, issueText, tokenError, config, noWorkspace, componentsReady, componentCount, a11y, setA11y, branch, refreshBranch, reloadConfig, brand, mode, theme, version, bump, toast, toasts, figma, error]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
