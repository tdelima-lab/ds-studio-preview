import { useEffect, useState } from 'react';
import { Braces, GitCompare, ShieldCheck, Hammer, Activity, CheckCircle2, AlertTriangle, CircleDashed, MinusCircle } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { figmaStep } from '../lib/figma-state.js';
import { Card, Badge, BumpBadge, Empty, Rich, CurtainNumber, Skeleton, SkeletonGate, Pending, Tooltip } from '../ui/index.jsx';
import { navigate } from '../App.jsx';
import { HealthCard, LastChangeCard, ThemeTree, OverviewSkeleton } from './OverviewHealth.jsx';

// Estado de cada passo na linha do tempo: cor, ícone e texto (nunca só cor).
const FLOW_STATUS = {
  done: { tone: 'success', icon: CheckCircle2 },
  warn: { tone: 'warning', icon: AlertTriangle },
  todo: { tone: 'secondary', icon: CircleDashed },
  off: { tone: 'secondary', icon: MinusCircle },
  unknown: { tone: 'secondary', icon: MinusCircle },
};

/** Os mesmos passos da faixa do topo, em linha do tempo: o que é, como está agora e para que serve. */
function FlowTimeline({ steps }) {
  const { t } = useStudio();
  return (
    <ol className="flow-line">
      {steps.map((s, i) => {
        const status = s.off ? 'off' : s.unknown ? 'unknown' : s.s || 'todo';
        const { tone, icon } = FLOW_STATUS[status];
        return (
          <li key={s.path} className={`flow-item ${s.loading ? 'loading' : status}`}>
            <span className="num" aria-hidden>{i + 1}</span>
            <div className="flow-body">
              <div className="flow-head">
                {s.off ? <b>{s.t}</b> : <button type="button" className="link" onClick={() => navigate(s.path)}><b>{s.t}</b></button>}
                <Pending loading={Boolean(s.loading)} sk={<Skeleton w={72} h={20} radius={999} />}><Badge tone={tone} icon={icon}>{t(s.label ?? `ov.flow.status.${status}`)}</Badge></Pending>
              </div>
              <div className="flow-now"><Pending loading={Boolean(s.loading)} sk={<Skeleton w={150} h={10} />}>{s.off ? t('nav.components.none') : s.unknown ? t('ov.flow.unknown') : s.d}</Pending></div>
              <p className="flow-what">{t(`ov.how.${s.path}`)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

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
  // loading: ainda não chegou · unknown: a leitura do git falhou, então não dá para dizer que está em dia
  const gitWait = { loading: git === undefined, unknown: git === null };
  const steps = [
    { path: 'figma', t: t('nav.figma'), d: figmaText, s: fig.state, loading: !figma.queue && !figma.offline },
    { path: 'tokens', t: t('nav.tokens'), d: errors.length ? t('ov.step.tokens.errors', { n: theme.length, errors: errors.length }) : t('ov.step.tokens', { n: theme.length }), s: errors.length ? 'warn' : 'done', ...gitWait },
    { path: 'themes', t: t('nav.themes'), d: t('ov.step.themes', { n: themes }), s: 'done' },
    { path: 'components', t: t('nav.components'), d: t('ov.step.components', { n: components.length, fails: contrastErrors.length }), s: componentCount === 0 ? '' : contrastErrors.length ? 'warn' : 'done', off: componentCount === 0, ...gitWait },
    { path: 'build', t: t('nav.build'), d: manifest ? `${manifest.platforms.join(', ')} · ${ago(manifest.builtAt)}` : t('ov.step.build.none'), s: manifest ? 'done' : '', loading: manifest === undefined, label: manifest ? 'ov.flow.status.built' : undefined },
    { path: 'pr', t: t('nav.pr'), d: git?.diff.length ? t('ov.step.pr', { n: git.diff.length }) : t('ov.step.pr.none'), s: git?.diff.length ? 'warn' : 'done', ...gitWait },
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
          {/* mesmos passos da faixa do topo e do menu: nome, ordem e número não podem divergir */}
          <FlowTimeline steps={steps} />
        </Card>
      </div>
    </div>
  );
}
