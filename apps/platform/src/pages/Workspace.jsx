import { useEffect, useState } from 'react';
import { FolderOpen, FolderPlus, GitBranch, Loader2, Check, History, Search, Info } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Button, Field, Select, Badge, Alert, Empty, Rich } from '../ui/index.jsx';
import { FolderField } from '../ui/folder-picker.jsx';

const short = (p, parent) => (parent && p.startsWith(parent + '/') ? `…/${p.slice(parent.length + 1)}` : p);

export default function Workspace() {
  const { toast, noWorkspace, t, errText } = useStudio();
  const [ws, setWs] = useState(null);
  const [path, setPath] = useState('');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [form, setForm] = useState({ path: '', owner: '', repo: '', provider: 'github' });
  useEffect(() => { api('/api/workspace').then(setWs); }, []);

  const open = async (p) => {
    setBusy(p); setErr(null);
    try { await api('/api/workspace', { method: 'PUT', body: { path: p } }); toast(t('toast.wsOpened'), p, 'success'); setTimeout(() => location.assign('#/overview') || location.reload(), 400); }
    catch (e) { setErr(errText(e)); setBusy(null); }
  };
  const create = async () => {
    setBusy('init'); setErr(null);
    try {
      const r = await api('/api/workspace/init', { method: 'POST', body: form });
      toast(t('toast.wsCreated'), r.path, 'success'); setTimeout(() => { location.hash = '#/overview'; location.reload(); }, 400);
    } catch (e) { setErr(errText(e)); setBusy(null); }
  };
  if (!ws) return null;
  const list = [...ws.found.map((p) => ({ p, kind: 'found' })), ...ws.recent.filter((r) => !ws.found.includes(r)).map((p) => ({ p, kind: 'recent' }))];
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v, ...(k === 'path' && !f.repoTouched ? { repo: (v?.target ? v.target.value : v).split('/').pop() } : {}) }));

  return (
    <div className="page" style={{ maxWidth: 860 }}>
      <div className="page-header">
        <div><h1>{t('nav.workspace')}</h1><p><Rich text={t('ws.lead')} /></p></div>
      </div>
      {noWorkspace && <Alert tone="info" title={t('ws.none')}>{t('ws.none.d')}</Alert>}
      {err && <Alert tone="danger" title={err} />}

      {ws.current && (
        <Card title={t('ws.current')} action={<Badge tone="success" icon={Check}>{t('th.active')}</Badge>}>
          <div className="stack small">
            <div className="row between"><span className="muted">{t('ws.folder')}</span><code>{ws.current.path}</code></div>
            <div className="row between"><span className="muted">{t('st.repoName')}</span><span>{ws.current.git?.owner ? `${ws.current.git.owner}/${ws.current.git.repo}` : <span className="muted">{t('ws.notConfigured')}</span>} <Badge>{ws.current.git?.provider ?? 'github'}</Badge></span></div>
            <div className="row between"><span className="muted">{t('ws.localGit')}</span><span>{ws.current.repo.isRepo ? <span className="row" style={{ gap: 6 }}><GitBranch size={14} /><code>{ws.current.repo.branch}</code> · {t('ws.changed', { n: ws.current.repo.changed.length })}</span> : <Badge tone="warning">{t('ws.notRepo')}</Badge>}</span></div>
          </div>
        </Card>
      )}

      <Card title={t('ws.open')} description={t('ws.open.d', { parent: ws.parent })} flush>
        {list.length ? (
          <div className="table-wrap">
            <table className="table">
              <tbody>{list.map(({ p, kind }) => (
                <tr key={p}>
                  <td style={{ width: 24 }}>{kind === 'found' ? <Search size={14} className="muted" /> : <History size={14} className="muted" />}</td>
                  <td><b>{p.split('/').pop()}</b><div className="chain">{short(p, ws.parent)}</div></td>
                  <td style={{ textAlign: 'right' }}><Button size="sm" variant="outline" icon={busy === p ? Loader2 : FolderOpen} className={busy === p ? 'is-loading' : ''} disabled={Boolean(busy)} onClick={() => open(p)}>{t('ui.open')}</Button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div style={{ padding: '0 24px 16px' }}><Empty icon={FolderOpen} title={t('ws.empty')}>{t('ws.empty.d')}</Empty></div>}
        <div className="card-content row" style={{ flexWrap: 'nowrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}><FolderField id="ws-path" placeholder={t('ws.path.placeholder')} value={path} onChange={setPath} onEnter={() => open(path)} /></div>
          <Button icon={FolderOpen} disabled={!path || Boolean(busy)} onClick={() => open(path)}>{t('ws.openPath')}</Button>
        </div>
      </Card>

      <Card title={t('ws.create')} description={t('ws.create.d')}
        footer={<Button icon={busy === 'init' ? Loader2 : FolderPlus} className={busy === 'init' ? 'is-loading' : ''} disabled={!form.path || Boolean(busy)} onClick={create}>{t('ws.createOpen')}</Button>}>
        <div className="stack" style={{ gap: 16 }}>
          <Field label={t('ws.folder')} id="i-path" hint={t('ws.folder.hint', { parent: ws.parent })}>
            <input id="i-path" className="input mono" placeholder="ds-acme" value={form.path} onChange={set('path')} />
          </Field>
          <div className="grid grid-3">
            <Field label={t('st.provider')} id="i-prov"><Select id="i-prov" value={form.provider} onChange={set('provider')} options={[{ value: 'github', label: 'GitHub' }, { value: 'bitbucket', label: 'Bitbucket' }, { value: 'gitea', label: 'Gitea / Forgejo' }, { value: 'gitlab', label: 'GitLab' }]} /></Field>
            <Field label={t(form.provider === 'bitbucket' ? 'st.owner.bitbucket' : 'st.owner')} id="i-owner"><input id="i-owner" className="input" placeholder="tdelima-lab" value={form.owner} onChange={set('owner')} /></Field>
            <Field label={t('st.repoName')} id="i-repo"><input id="i-repo" className="input" value={form.repo} onChange={(e) => setForm((f) => ({ ...f, repo: e.target.value, repoTouched: true }))} /></Field>
          </div>
          <div className="row small muted"><Info size={14} /><Rich text={t('ws.after')} /></div>
        </div>
      </Card>
    </div>
  );
}
