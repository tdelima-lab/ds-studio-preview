import { useEffect, useState } from 'react';
import { Save, PlugZap, Loader2, Check, AlertCircle } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Button, Field, Select, Badge, Alert, Rich } from '../ui/index.jsx';

export default function Settings() {
  const { config, reloadConfig, toast, t, errText } = useStudio();
  const [git, setGit] = useState(config.git);
  const [author, setAuthor] = useState(config.author ?? { name: '', email: '' });
  const [token, setToken] = useState('');
  const savedAuth = { kind: config.secrets.auth?.kind ?? 'api', email: config.secrets.auth?.email ?? '' };
  const [auth, setAuth] = useState(savedAuth);
  const isBB = git.provider === 'bitbucket';
  const [check, setCheck] = useState(null);
  const set = (k) => (e) => setGit({ ...git, [k]: e?.target ? e.target.value : e });
  const providers = config.gitProviders;
  const provider = providers[git.provider] ?? providers.github;
  const changeProvider = (id) => {
    const defaults = Object.values(providers).map((p) => p.defaultUrl);
    // troca a URL só se ela ainda for o padrão de outro provedor (preserva URLs self-hosted)
    setGit({ ...git, provider: id, baseUrl: !git.baseUrl || defaults.includes(git.baseUrl) ? providers[id].defaultUrl : git.baseUrl });
    setCheck(null);
  };

  // status: idle | saving | saved | error
  const [status, setStatus] = useState('idle');
  const [saveError, setSaveError] = useState(null);
  const [testing, setTesting] = useState(false);
  const dirty = JSON.stringify(git) !== JSON.stringify(config.git)
    || JSON.stringify(author) !== JSON.stringify(config.author ?? { name: '', email: '' })
    || token !== ''
    || (isBB && JSON.stringify(auth) !== JSON.stringify(savedAuth));
  useEffect(() => { if (dirty && status === 'saved') setStatus('idle'); }, [dirty]); // eslint-disable-line

  // O repositório só pode ser salvo depois de um teste bem-sucedido com exatamente estes valores.
  const repoKey = JSON.stringify({ ...git, token, ...(isBB ? { auth } : {}) });
  const repoDirty = JSON.stringify(git) !== JSON.stringify(config.git) || token !== '' || (isBB && JSON.stringify(auth) !== JSON.stringify(savedAuth));
  const verified = check?.ok && check.canPush !== false && check.key === repoKey;
  const checkStale = check && check.key !== repoKey;
  const canSave = dirty && (!repoDirty || verified);

  const test = async () => {
    setTesting(true);
    const key = repoKey;
    try { setCheck({ ...(await api('/api/git/check', { method: 'POST', body: { git, ...(token ? { token } : {}), ...(isBB ? { auth } : {}) } })), key }); }
    catch (e) { setCheck({ ok: false, reason: e.message, key }); }
    finally { setTesting(false); }
  };

  const save = async () => {
    setStatus('saving'); setSaveError(null);
    try {
      await api('/api/config', { method: 'PUT', body: { git, author, ...(token || isBB ? { secrets: { ...(token ? { gitToken: token } : {}), ...(isBB ? { auth } : {}) } } : {}) } });
      setToken('');
      await reloadConfig();
      setStatus('saved');
      toast(t('toast.saved'), git.owner && git.repo ? `${provider.label}: ${git.owner}/${git.repo}` : t('toast.saved.incomplete'), 'success');
      setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), 2500);
    } catch (e) {
      setStatus('error'); setSaveError(errText(e));
      toast(t('fail.save'), errText(e), 'error');
    }
  };

  const SaveButton = () => (
    <Button icon={status === 'saving' ? Loader2 : status === 'saved' ? Check : Save} className={status === 'saving' ? 'is-loading' : ''}
      variant={status === 'saved' ? 'secondary' : 'primary'} disabled={status === 'saving' || !canSave} title={repoDirty && !verified ? t('st.testFirst') : undefined} onClick={save}>
      {t(status === 'saving' ? 'save.saving' : status === 'saved' ? 'save.saved' : 'save.save')}
    </Button>
  );
  const dirtyBadge = dirty && status !== 'saving' ? <Badge tone="warning">{t('save.dirty')}</Badge> : null;

  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="page-header"><div><h1>{t('nav.settings')}</h1><p><Rich text={t('st.lead', { name: config.workspace?.name, env: `${git.provider?.toUpperCase()}_TOKEN` })} /></p></div></div>
      <Card title={t('st.repo')} description={t('st.repo.d', { review: t(`pr.review.${provider.reviewName === 'merge request' ? 'mr' : 'pr'}`) })}
        footer={<><SaveButton /><Button variant="outline" icon={testing ? Loader2 : PlugZap} className={testing ? 'is-loading' : ''} disabled={testing} onClick={test}>{t(testing ? 'test.testing' : 'test.test')}</Button>
          {repoDirty && !check && <span className="small muted">{t('check.untested')}</span>}
          {check && !checkStale && (check.ok ? <Badge tone={check.canPush ? 'success' : 'danger'} icon={check.canPush ? Check : AlertCircle}>{check.canPush ? t(check.pushChecked ? 'check.okTested' : 'check.ok', { provider: check.provider, repo: check.fullName }) : t('check.noWrite')}</Badge>
            : <Badge tone="danger" icon={AlertCircle}>{check.reason === 'Incompleto' ? t('check.incomplete') : check.reason === 'BB_EMAIL_REQUIRED' ? t('check.bbEmail') : ({ 'HTTP 401': t('check.http401'), 'HTTP 403': t('check.http403'), 'HTTP 404': t('check.http404') }[check.reason] ?? t('check.failed', { reason: check.reason }))}</Badge>)}
          {checkStale && repoDirty && <span className="small muted">{t('check.stale')}</span>}</>}>
        <div className="stack" style={{ gap: 16 }}>
          <Field label={t('st.provider')} id="g-provider" hint={t('st.provider.hint')}>
            <Select id="g-provider" value={git.provider ?? 'github'} onChange={changeProvider} options={Object.entries(providers).map(([value, p]) => ({ value, label: p.label }))} />
          </Field>
          <Field label="URL" id="g-url" hint={t(git.provider === 'github' ? 'st.url.github' : git.provider === 'bitbucket' ? 'st.url.bitbucket' : 'st.url.selfhosted')}><input id="g-url" className="input" value={git.baseUrl} onChange={set('baseUrl')} placeholder={provider.defaultUrl} /></Field>
          <div className="grid grid-2">
            <Field label={t(git.provider === 'bitbucket' ? 'st.owner.bitbucket' : 'st.owner')} id="g-owner"><input id="g-owner" className="input" value={git.owner} onChange={set('owner')} /></Field>
            <Field label={t('st.repoName')} id="g-repo"><input id="g-repo" className="input" value={git.repo} onChange={set('repo')} /></Field>
            <Field label={t('st.base')} id="g-base"><input id="g-base" className="input" value={git.baseBranch} onChange={set('baseBranch')} /></Field>
            <Field label={t('st.prefix')} id="g-prefix"><input id="g-prefix" className="input" value={git.branchPrefix} onChange={set('branchPrefix')} /></Field>
          </div>
          <Field label={t('st.push')} id="g-push" hint={t('st.push.hint')}>
            <Select id="g-push" value={git.pushVia} onChange={set('pushVia')} options={[{ value: 'token', label: t('st.push.token') }, { value: 'remote', label: t('st.push.remote', { remote: git.remote }) }]} />
          </Field>
          {isBB && (
            <div className="grid grid-2">
              <Field label={t('st.bb.kind')} id="g-bbkind" hint={t(auth.kind === 'access' ? 'st.bb.kind.access.hint' : 'st.bb.kind.api.hint')}>
                <Select id="g-bbkind" value={auth.kind} onChange={(v) => setAuth({ ...auth, kind: v })} options={[{ value: 'api', label: t('st.bb.kind.api') }, { value: 'access', label: t('st.bb.kind.access') }]} />
              </Field>
              {auth.kind === 'api' && (
                <Field label={t('st.bb.email')} id="g-bbemail" hint={t('st.bb.email.hint')}>
                  <input id="g-bbemail" className="input" type="email" autoComplete="email" value={auth.email} onChange={(e) => setAuth({ ...auth, email: e.target.value })} />
                </Field>
              )}
            </div>
          )}
          <Field label={t('st.token')} id="g-token" hint={config.secrets.gitToken && git.provider === config.git.provider ? t('st.token.set') : t(`st.tokenHint.${git.provider ?? 'github'}`)}>
            <input id="g-token" className="input" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={config.secrets.gitToken && git.provider === config.git.provider ? '••••••••' : ''} />
          </Field>
        </div>
      </Card>
      <Card title={t('st.author')} description={t('st.author.d')} footer={<><SaveButton />{dirtyBadge}</>}>
        <div className="grid grid-2">
          <Field label={t('tk.new.name')} id="a-name"><input id="a-name" className="input" value={author.name} onChange={(e) => setAuthor({ ...author, name: e.target.value })} /></Field>
          <Field label={t('th.preview.email')} id="a-email"><input id="a-email" className="input" value={author.email} onChange={(e) => setAuthor({ ...author, email: e.target.value })} /></Field>
        </div>
      </Card>
      {saveError && <Alert tone="danger" title={t('fail.save')}>{saveError}</Alert>}
      <Alert tone="info" title={t('st.themesNote')}><Rich text={t('st.themesNote.d')} /></Alert>
    </div>
  );
}
