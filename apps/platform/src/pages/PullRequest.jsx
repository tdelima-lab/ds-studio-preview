import { useCallback, useEffect, useRef, useState } from 'react';
import { GitPullRequest, Loader2, ExternalLink, GitBranch, GitCommit, Upload, CheckCircle2, RefreshCw, GitCompare, ShieldCheck } from 'lucide-react';
import { api, isColor } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { accessProblem } from '../lib/provider-check.js';
import { Card, Button, Badge, Alert, DiffKind, BumpBadge, Empty, Field, Swatch, Rich } from '../ui/index.jsx';
import { navigate } from '../App.jsx';
import { useBranchActions, StartBranchDialog } from '../ui/branch.jsx';
import { GitBranchPlus, ArrowDown, ArrowUp } from 'lucide-react';

const STEP_ICON = { branch: GitBranch, add: CheckCircle2, commit: GitCommit, push: Upload, 'pull-request': GitPullRequest };
const Val = ({ v }) => (v === undefined ? null : <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{isColor(v) && <Swatch value={v} />}<code>{String(v)}</code></span>);

export default function PullRequest() {
  const { toast, version, bump, branch, refreshBranch, t, errText, config } = useStudio();
  const { busy: bBusy, sync, start } = useBranchActions();
  const [startOpen, setStartOpen] = useState(false);
  const [st, setSt] = useState(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  // Título enviado continua na tela até haver algo novo para commitar.
  const sent = useRef(null);
  const load = () => api('/api/git/status').then((s) => {
    setSt(s); setMessage(s.message);
    if (s.diff.length || s.pending?.length) sent.current = null;
    setTitle(sent.current ?? s.message.split('\n')[0]);
  });
  // Testa o token antes do clique: sem isso, a falta de acesso só aparecia no push, com o commit já feito.
  const [access, setAccess] = useState(null);
  const [testing, setTesting] = useState(false);
  const testAccess = useCallback(() => {
    setTesting(true);
    return api('/api/git/check').then(setAccess).catch((e) => setAccess({ ok: false, reason: e.message })).finally(() => setTesting(false));
  }, []);
  useEffect(() => { testAccess(); }, [testAccess, config?.workspace?.path, config?.git?.provider, config?.git?.owner, config?.git?.repo]);
  useEffect(() => { load(); }, [version]);
  if (!st) return null;
  const rv = st.reviewName === 'merge request' ? 'mr' : 'pr';
  const review = t(`pr.review.${rv}`);
  const abbr = rv.toUpperCase();
  const errors = st.issues.filter((i) => i.level === 'error');
  const problem = st.hasToken && st.git.owner && st.git.repo ? accessProblem(access) : null; // sem token ou repositório, o aviso de configuração já diz
  const ready = !problem && st.info.isRepo && st.hasToken && st.git.owner && st.git.repo && (st.diff.length > 0 || st.pending?.length > 0 || (branch && !branch.onBase && branch.ahead > 0));
  // nada para commitar: o botão só envia a branch e abre (ou atualiza) o PR
  const nothingToCommit = !st.diff.length && !st.pending?.length;

  const open = async () => {
    setBusy(true); setResult(null);
    try { const r = await api('/api/git/pr', { method: 'POST', body: { title, message, description } }); setResult(r); sent.current = title; toast(t(r.updated ? 'toast.prUpdated' : 'toast.prOpened'), r.url, 'success'); bump(); }
    catch (e) { setResult({ error: errText(e), log: e.data?.log, pushed: e.data?.pushed }); toast(t('fail.pr'), errText(e), 'error'); }
    finally { setBusy(false); refreshBranch(false); }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div><h1>{t('nav.pr')}</h1><p>{t('pr.lead', { review, provider: st.provider ?? t('pr.providerFallback') })}</p></div>
        <Button variant="outline" size="sm" icon={RefreshCw} onClick={load}>{t('ui.refresh')}</Button>
      </div>

      {st.info.nestedIn && <Alert tone="danger" title={t('error.WORKSPACE_NESTED_REPO', { path: config?.workspace?.path, parent: st.info.nestedIn })} />}
      {!st.info.isRepo && !st.info.nestedIn && <Alert tone="warning" title={t('pr.notRepo')}><Rich text={t('pr.notRepo.d', { provider: st.provider })} /></Alert>}
      {st.info.isRepo && (!st.hasToken || !st.git.owner) && <Alert tone="warning" title={t('pr.notConfigured', { provider: st.provider })}>{t('pr.notConfigured.d')} <a href="#/settings">{t('nav.settings')}</a>.</Alert>}
      {problem && (
        <Alert tone="warning" title={t('pr.noAccess', { provider: st.provider, repo: `${st.git.owner}/${st.git.repo}` })}>
          <p style={{ margin: 0 }}>{t(problem.key, problem.params)}</p>
          <p style={{ margin: '4px 0 0' }}>{t('pr.noAccess.d', { abbr })}</p>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <Button size="sm" variant="outline" icon={testing ? Loader2 : RefreshCw} className={testing ? 'is-loading' : ''} disabled={testing} onClick={testAccess}>{t(testing ? 'test.testing' : 'pr.noAccess.retry')}</Button>
            <a className="btn btn-sm btn-ghost" href="#/settings">{t('nav.settings')}</a>
          </div>
        </Alert>
      )}

      {branch?.isRepo && branch.hasHead && (
        <Card title={t('br.title')} description={t('br.d', { base: branch.base, abbr })}
          action={<Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => refreshBranch(true)} aria-label={t('br.fetch')}>{t('br.fetch')}</Button>}
          footer={<>
            {branch.onBase
              ? <Button icon={GitBranchPlus} onClick={() => setStartOpen(true)}>{t('br.start')}</Button>
              : <Button variant="outline" icon={bBusy === 'sync' ? Loader2 : RefreshCw} className={bBusy === 'sync' ? 'is-loading' : ''} disabled={Boolean(bBusy)} onClick={sync}>{t('br.sync', { base: branch.base })}</Button>}
            {!branch.onBase && <Button variant="ghost" icon={GitBranchPlus} onClick={() => setStartOpen(true)}>{t('br.new')}</Button>}
          </>}>
          <div className="grid grid-3">
            <div className="stat"><div className="label">{t('br.current')}</div><div className="value" style={{ fontSize: 15 }}><code>{branch.branch}</code></div><div className="hint">{branch.onBase ? <Badge tone="warning">{t('br.isBase')}</Badge> : <Badge tone="success">{t('br.isWork')}</Badge>}</div></div>
            <div className="stat"><div className="label">{t('br.vs', { base: branch.remoteBase })}</div>
              <div className="value" style={{ fontSize: 18 }}>{branch.hasRemoteBase ? <span className="row" style={{ gap: 12 }}><span className="bc-behind"><ArrowDown size={16} />{branch.behind}</span><span className="bc-ahead"><ArrowUp size={16} />{branch.ahead}</span></span> : '—'}</div>
              <div className="hint">{branch.hasRemoteBase ? t('br.aheadBehind', { behind: branch.behind, ahead: branch.ahead }) : t('br.noRemote')}</div></div>
            <div className="stat"><div className="label">{t('br.uncommitted')}</div><div className="value">{branch.dirty}</div><div className="hint">{t('br.uncommitted.d')}</div></div>
          </div>
        </Card>
      )}
      <StartBranchDialog open={startOpen} onClose={() => setStartOpen(false)} onStart={start} busy={bBusy === 'start'} />

      <div className="grid grid-2">
        {/* mesma receita de cor dos cartões da Visão geral (e dos badges) */}
        <Card className={`stat-card stat-tone-${st.diff.length ? 'warning' : 'success'}`}><div className="stat"><div className="label">{t('pr.changed')} <span className="stat-icon" aria-hidden><GitCompare /></span></div><div className="value">{st.diff.length}</div><div className="hint"><BumpBadge bump={st.bump.bump} /></div></div></Card>
        <Card className={`stat-card stat-tone-${errors.length ? 'danger' : 'success'}`}><div className="stat"><div className="label">{t('pr.governance')} <span className="stat-icon" aria-hidden><ShieldCheck /></span></div><div className="value">{errors.length ? t('pr.errors', { n: errors.length }) : 'OK'}</div><div className="hint">{t(errors.length ? 'pr.governance.errors' : 'pr.governance.ok', { abbr })}</div></div></Card>
      </div>

      <Card title={t('pr.changes')} description={t('pr.changes.d')} flush>
        {st.diff.length ? (
          <div className="table-wrap" style={{ maxHeight: 420 }}>
            <table className="table">
              <thead><tr><th>{t('fg.col.change')}</th><th>{t('tk.col.token')}</th><th>{t('fg.col.layer')}</th><th>{t('pr.before')}</th><th>{t('pr.after')}</th></tr></thead>
              <tbody>{st.diff.map((c) => (
                <tr key={c.file + c.name}><td><DiffKind kind={c.kind} /></td><td><div className="token-name">{c.name}</div><div className="chain">{c.file}</div></td><td><Badge tone="secondary">{t(`layer.${c.layer}`)}</Badge></td><td><Val v={c.before} /></td><td><Val v={c.after} /></td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div style={{ padding: 24 }}><Empty icon={GitPullRequest} title={t('pr.noChanges')}>{t('pr.noChanges.d')} <a href="#/tokens" onClick={() => navigate('tokens')}>{t('pr.goTokens')}</a></Empty></div>}
      </Card>

      <div className="grid grid-2">
        <Card title={t('pr.commitCard', { abbr })} description={t('pr.commitCard.d')}
          footer={<Button icon={busy ? Loader2 : GitPullRequest} disabled={!ready || busy} onClick={open}>{busy ? t('pr.sending') : branch && !branch.onBase ? t(nothingToCommit ? 'pr.sendOnly' : 'pr.openFrom', { abbr, branch: branch.branch }) : t('pr.createAll', { abbr })}</Button>}>
          <div className="stack" style={{ gap: 16 }}>
            <Field label={t('pr.title', { abbr })} id="pr-title"><input id="pr-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label={t('pr.context')} id="pr-desc" hint={t('pr.context.hint')}><textarea id="pr-desc" className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
            {nothingToCommit
              ? <p className="small muted">{t('pr.nothingToCommit', { abbr })}</p>
              : <>
                  <Field label={t('pr.message')} id="pr-msg"><textarea id="pr-msg" className="textarea mono" style={{ minHeight: 160 }} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
                  {st.pending?.length > 0 && <div className="small muted">{t('pr.files', { n: st.pending.length })} {st.pending.slice(0, 6).map((f) => <code key={f} className="path-chip" title={f}>{f}</code>)}{st.pending.length > 6 ? t('diag.more', { n: st.pending.length - 6 }) : ''}</div>}
                </>}
          </div>
        </Card>
        <Card title={t('pr.result')} description={t('pr.result.d')}>
          {!result && <p className="muted small"><Rich text={t('pr.paths', { abbr })} /></p>}
          {result?.error && <Alert tone="danger" title={result.error}>{result.pushed && t('hint.retryPr')}</Alert>}
          {result?.log && (
            <div className="timeline" style={{ marginTop: 12 }}>{result.log.map((l, i) => { const I = STEP_ICON[l.step] ?? CheckCircle2; return (
              <div key={i} className="item"><I size={16} style={{ marginTop: 2 }} /><div><b>{t(`pr.step.${l.step}`)}</b><div className="small muted">{l.code ? t(`pr.log.${l.code}`, l.params) : Array.isArray(l.detail) ? l.detail.join(', ') : l.detail}</div></div><span /></div>); })}</div>
          )}
          {result?.url && <a className="btn btn-outline" style={{ marginTop: 12 }} href={result.url} target="_blank" rel="noreferrer">{t(result.updated ? 'pr.link.updated' : 'pr.link.open', { abbr, number: result.number, provider: result.provider })} <ExternalLink size={14} /></a>}
        </Card>
      </div>
    </div>
  );
}
