import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, FolderGit2, ChevronsUpDown, LayoutDashboard, Shapes, Braces, Palette, Component, Hammer, GitPullRequest, Settings, BookOpen, Moon, Sun, ExternalLink, ScanSearch, Accessibility } from 'lucide-react';
import { useStudio } from './lib/store.jsx';
import { Alert, Rich, useTabThumb, PageSkeleton, Skeleton, SkeletonGate, PageBoundary, Tooltip } from './ui/index.jsx';
import { OverviewPageSkeleton } from './pages/OverviewHealth.jsx';
import { BranchChip, BranchBanner } from './ui/branch.jsx';
import { LANGS } from './lib/messages.js';
import Overview from './pages/Overview.jsx';
import FigmaSync from './pages/FigmaSync.jsx';
import Tokens from './pages/Tokens.jsx';
import Themes from './pages/Themes.jsx';
import Components from './pages/Components.jsx';
import Build from './pages/Build.jsx';
import PullRequest from './pages/PullRequest.jsx';
import SettingsPage from './pages/Settings.jsx';
import WorkspacePage from './pages/Workspace.jsx';
import Diagnostics from './pages/Diagnostics.jsx';

export const ROUTES = [
  { path: 'overview', label: 'nav.overview', icon: LayoutDashboard, el: Overview },
  { path: 'diagnostics', label: 'nav.diagnostics', icon: ScanSearch, el: Diagnostics },
  { path: 'figma', label: 'nav.figma', icon: Shapes, el: FigmaSync, step: 1 },
  { path: 'tokens', label: 'nav.tokens', icon: Braces, el: Tokens, step: 2 },
  { path: 'themes', label: 'nav.themes', icon: Palette, el: Themes, step: 3 },
  { path: 'components', label: 'nav.components', icon: Component, el: Components, step: 4 },
  { path: 'build', label: 'nav.build', icon: Hammer, el: Build, step: 5 },
  { path: 'pr', label: 'nav.pr', icon: GitPullRequest, el: PullRequest, step: 6 },
];

export const navigate = (path) => { location.hash = `/${path}`; };
function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '') || 'overview';
  const [r, setR] = useState(read);
  useEffect(() => { const f = () => setR(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}

export default function App() {
  const route = useRoute();
  const [base, ...rest] = route.split('/');
  const { config, noWorkspace, componentCount, a11y, setA11y, figma, toasts, error, lang, setLang, t } = useStudio();
  const langThumb = useTabThumb(lang);
  const [appTheme, setAppTheme] = useState(() => localStorage.getItem('dss-app-theme') ?? 'light');
  useEffect(() => { document.documentElement.dataset.appTheme = appTheme; try { localStorage.setItem('dss-app-theme', appTheme); } catch {} }, [appTheme]);


  const EXTRA = [{ path: 'settings', label: 'nav.settings', el: SettingsPage }, { path: 'workspace', label: 'nav.workspace', el: WorkspacePage }];
  const current = noWorkspace ? EXTRA[1] : [...ROUTES, ...EXTRA].find((r) => r.path === base) ?? ROUTES[0];
  const Page = current.el;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="logo"><Braces size={16} /></div>
          <div><strong>DS Studio</strong><small>{t('app.tool')}</small></div>
        </div>
        <a href="#/workspace" className="ws-switch" aria-current={current.path === 'workspace' ? 'page' : undefined}>
          <FolderGit2 size={16} />
          {!config && !noWorkspace && !error
            ? <SkeletonGate as="span" className="ws-name"><Skeleton w={96} h={12} /><Skeleton w={72} h={9} style={{ marginTop: 5 }} /></SkeletonGate>
            : <span className="ws-name"><b>{config?.workspace?.name ?? t('app.noWorkspace')}</b><small>{config ? (config.git?.owner ? `${config.git.owner}/${config.git.repo}` : t('app.repoNotSet')) : t('app.openOrCreate')}</small></span>}
          <ChevronsUpDown size={14} className="muted" />
        </a>
        <div className="nav-label">{t('nav.platform')}</div>
        {!noWorkspace && ROUTES.map((r) => {
          const inner = <>{r.step ? <span className="nav-step">{r.step}</span> : <r.icon />}{t(r.label)}</>;
          // Sem componentes no DS, a página não tem o que mostrar: o item fica desabilitado (não clicável), com o motivo no title
          if (r.path === 'components' && componentCount === 0 && current.path !== 'components') {
            return <Tooltip key={r.path} text={t('nav.components.none')}>{(tip) => <span className="nav-item disabled" role="link" aria-disabled="true" tabIndex={0} {...tip}>{inner}</span>}</Tooltip>;
          }
          return (
            <a key={r.path} href={`#/${r.path}`} className="nav-item" aria-current={current.path === r.path ? 'page' : undefined}>
              {inner}
              {r.path === 'figma' && <span className={`status-dot ${figma.connected ? 'on' : ''}`} style={{ marginLeft: 'auto' }} title={t(figma.connected ? 'app.pluginOn' : 'app.pluginOff')} />}
            </a>
          );
        })}
        {!noWorkspace && <>
        <div className="nav-label">{t('nav.tools')}</div>
        <a className="nav-item" href="http://localhost:6006" target="_blank" rel="noreferrer"><BookOpen />Storybook<ExternalLink size={12} style={{ marginLeft: 'auto', width: 12 }} /></a>
        <div className="sidebar-footer">
          <a href="#/settings" className="nav-item" aria-current={current.path === 'settings' ? 'page' : undefined}><Settings />{t('nav.settings')}</a>
        </div>
        </>}
      </aside>
      <div className="main">
        <header className="topbar">
          <span className="crumb truncate" title={`DS Studio / ${t(current.label)}`}>DS Studio / <b>{t(current.label)}</b></span>
          <span className="spacer" />
          {config && !noWorkspace && <>
            <BranchChip />
          </>}
          {/* o tema do DS em análise (marca × modo) fica na página Temas; aqui só o tema da própria ferramenta, para não confundir */}
          <div className="tabs lang-switch" role="radiogroup" aria-label="Idioma / Language" ref={langThumb}>
            {LANGS.map((l) => <button key={l.value} role="radio" aria-checked={lang === l.value} className="tab" aria-selected={lang === l.value} onClick={() => setLang(l.value)}>{l.label}</button>)}
          </div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm a11y-toggle" aria-pressed={a11y} aria-label={t('app.a11y')} title={t(a11y ? 'app.a11y.on' : 'app.a11y.off')} onClick={() => setA11y(!a11y)}><Accessibility size={16} /></button>
          <button className="btn btn-ghost btn-icon btn-sm" aria-label={t('app.toggleTheme')} onClick={() => setAppTheme(appTheme === 'dark' ? 'light' : 'dark')}>{appTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
        </header>
        {config && !noWorkspace && <BranchBanner />}
        <main className="content">
          <PageBoundary key={route} onHome={() => navigate('overview')}>
          {noWorkspace ? <Page params={rest} /> : error && !config ? (
            <div className="page"><Alert tone="danger" title={t('app.serverDown')}><Rich text={t('app.serverDown.d')} /></Alert></div>
          ) : config ? <Page params={rest} /> : current.path === 'overview' ? <OverviewPageSkeleton /> : <PageSkeleton />}
          </PageBoundary>
        </main>
      </div>
      <div className="toast-host" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
            {t.kind === 'success' && <CheckCircle2 className="toast-icon" aria-hidden />}
            {t.kind === 'error' && <AlertCircle className="toast-icon" aria-hidden />}
            <div className="stack" style={{ gap: 2 }}><span className="t">{t.title}</span>{t.description && <span className="d">{t.description}</span>}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
