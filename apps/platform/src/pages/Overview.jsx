import { useEffect, useState } from 'react';
import { Braces, GitCompare, ShieldCheck, Hammer, Activity } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { figmaStep } from '../lib/figma-state.js';
import { Card, Badge, BumpBadge, Empty, Rich, CurtainNumber, Skeleton, SkeletonGate, Pending, Tooltip } from '../ui/index.jsx';
import { navigate } from '../App.jsx';
import { HealthCard, LastChangeCard, ThemeTree, OverviewSkeleton } from './OverviewHealth.jsx';

export default function Overview() {
  const { theme, figma, config, version, componentCount, t, ago, activityText } = useStudio();
  // undefined = ainda carregando; null/[] = carregou e não tem. Assim o skeleton não vira "0" nem "Nada aqui ainda" antes da hora.
  const [git, setGit] = useState(undefined);
  const [manifest, setManifest] = useState(undefined);
  const [activity, setActivity] = useState(undefined);
  const [components, setComponents] = useState([]);
  const [overview, setOverview] = useState(null);
  useEffect(() => {
    api('/api/git/status').then(setGit).catch(() => setGit(null));
    api('/api/build/manifest').then(setManifest).catch(() => setManifest(null));
    api('/api/activity').then(setActivity).catch(() => setActivity([]));
    api('/api/components').then(setComponents).catch(() => {});
    api('/api/overview').then(setOverview).catch(() => setOverview(false));
  }, [version]);

  const errors = git?.issues.filter((i) => i.level === 'error') ?? [];
  const contrastErrors = errors.filter((i) => i.rule === 'contrast');
  const themes = config.themes.brands.length * config.themes.modes.length; // inclui derivados
  const fig = figmaStep(figma);
  const figmaText = fig.state === 'warn'
    ? [fig.changes && t('ov.step.figma.changes', { n: fig.changes }), fig.unmapped && t('ov.step.figma.unmapped', { n: fig.unmapped })].filter(Boolean).join(' · ')
    : figma.connected ? t('ov.step.figma.on', { file: figma.plugin?.fileName ? ` · ${figma.plugin.fileName}` : '' }) : t('ov.step.figma.off');
  const steps = [
    { path: 'figma', t: t('nav.figma'), d: figmaText, s: fig.state },
    { path: 'tokens', t: t('nav.tokens'), d: t('ov.step.tokens', { n: theme.length }), s: errors.length ? 'warn' : 'done' },
    { path: 'themes', t: t('nav.themes'), d: t('ov.step.themes', { n: themes }), s: 'done' },
    { path: 'components', t: t('nav.components'), d: t('ov.step.components', { n: components.length, fails: contrastErrors.length }), s: componentCount === 0 ? '' : contrastErrors.length ? 'warn' : 'done', off: componentCount === 0 },
    { path: 'build', t: t('nav.build'), d: manifest ? `${manifest.platforms.join(', ')} · ${ago(manifest.builtAt)}` : t('ov.step.build.none'), s: manifest ? 'done' : '' },
    { path: 'pr', t: t('nav.pr'), d: git?.diff.length ? t('ov.step.pr', { n: git.diff.length }) : t('ov.step.pr.none'), s: git?.diff.length ? 'warn' : 'done' },
  ];

  return (
    <div className="page page-overview">
      <div className="page-header">
        <div><h1>{t('nav.overview')}</h1><p>{t('ov.lead')}</p></div>
        {git?.info.isRepo && <Badge>branch: {git.info.branch}</Badge>}
      </div>

      {/* A faixa é o próprio cartão (sem o recuo do conteúdo do Card): o hover preenche a etapa inteira, de borda a borda. */}
      <nav className="pipeline" aria-label={t('ov.flow')}>
        {steps.map((s, i) => (
          // etapa sem conteúdo: aria-disabled (não disabled) para continuar recebendo foco e mostrar o motivo no tooltip
          <Tooltip key={s.path} text={s.off ? t('nav.components.none') : null}>{(tip) => (
            <button type="button" className={`pipe-step ${s.s}`} onClick={() => !s.off && navigate(s.path)} title={s.off ? tip.title : `${s.t} — ${s.d}`} aria-disabled={s.off || undefined} {...tip}>
              <span className="num">{i + 1}</span><span className="t">{s.t}</span><span className="d">{s.d}</span>
            </button>
          )}</Tooltip>
        ))}
      </nav>

      {overview ? <>
        <div className="grid grid-health">
          <HealthCard data={overview} />
          <LastChangeCard data={overview} />
        </div>
        <ThemeTree data={overview} />
      </> : overview === null && <OverviewSkeleton />}

      {/* cores dos cartões: mesma receita dos badges (fundo 8%, borda 30%, cor do estado); o texto do cartão já diz o estado */}
      <div className="grid grid-4">
        <Card className={`stat-card stat-tone-${'info'}`}><div className="stat"><div className="label">{t('nav.tokens')} <span className="stat-icon" aria-hidden><Braces /></span></div><div className="value"><CurtainNumber value={theme.length} /></div><div className="hint">{t('ov.stat.tokens')}</div></div></Card>
        <Card className={`stat-card stat-tone-${git === undefined ? 'neutral' : git?.diff.length ? 'warning' : 'success'}`}><div className="stat"><div className="label">{t('ov.stat.unpublished')} <span className="stat-icon" aria-hidden><GitCompare /></span></div><div className="value"><Pending loading={git === undefined} sk={<Skeleton w={40} h={28} />}><CurtainNumber value={git?.diff.length ?? '—'} /></Pending></div><div className="hint"><Pending loading={git === undefined} sk={<Skeleton w={90} h={10} />}>{git ? <BumpBadge bump={git.bump.bump} /> : t('ov.stat.repo')}</Pending></div></div></Card>
        <Card className={`stat-card stat-tone-${git === undefined ? 'neutral' : errors.length ? 'danger' : (git?.issues.length ?? 0) > errors.length ? 'warning' : 'success'}`}><div className="stat"><div className="label">{t('ov.stat.governance')} <span className="stat-icon" aria-hidden><ShieldCheck /></span></div><div className="value"><Pending loading={git === undefined} sk={<Skeleton w={40} h={28} />}><CurtainNumber value={errors.length} /></Pending></div><div className="hint"><Pending loading={git === undefined} sk={<Skeleton w={130} h={10} />}>{t('ov.stat.issues', { errors: errors.length, warnings: (git?.issues.length ?? 0) - errors.length })}</Pending></div></div></Card>
        <Card className={`stat-card stat-tone-${manifest === undefined ? 'neutral' : manifest ? 'success' : 'neutral'}`}><div className="stat"><div className="label">{t('ov.stat.lastBuild')} <span className="stat-icon" aria-hidden><Hammer /></span></div><div className="value" style={{ fontSize: 18 }}><Pending loading={manifest === undefined} sk={<Skeleton w={160} h={22} />}>{manifest ? ago(manifest.builtAt) : '—'}</Pending></div><div className="hint"><Pending loading={manifest === undefined} sk={<Skeleton w={70} h={10} />}>{manifest ? t('ov.stat.files', { n: manifest.outputs.length }) : t('ov.stat.runBuild')}</Pending></div></div></Card>
      </div>

      <div className="grid grid-2">
        <Card title={t('ov.activity')} description={t('ov.activity.d')}>
          {activity === undefined ? (
            <SkeletonGate className="stack" label={t('ov.activity')}>{[0, 1, 2, 3].map((i) => <div key={i} className="row" style={{ gap: 10 }}><Skeleton w={8} h={8} round /><Skeleton w={70} h={18} /><Skeleton w={`${50 - i * 6}%`} h={10} /></div>)}</SkeletonGate>
          ) : activity.length ? (
            <div className="timeline">{activity.slice(0, 12).map((a, i) => (
              <div key={i} className="item"><span className="dot" /><div><Badge tone="secondary">{t(`activity.kind.${a.kind}`)}</Badge> <span className="small"><Rich text={activityText(a)} /></span></div><span className="muted small">{ago(a.at)}</span></div>
            ))}</div>
          ) : <Empty icon={Activity} title={t('ov.activity.empty')}>{t('ov.activity.empty.d')}</Empty>}
        </Card>
        <Card title={t('ov.how')} description={t('ov.how.d')}>
          <ol className="stack small" style={{ paddingLeft: 18, margin: 0 }}>
            {['figma', 'adjust', 'docs', 'build', 'push', 'pr'].map((k) => <li key={k}><Rich text={t(`ov.how.${k}`)} /></li>)}
          </ol>
        </Card>
      </div>
    </div>
  );
}
