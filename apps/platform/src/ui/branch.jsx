import { useState } from 'react';
import { GitBranch, GitBranchPlus, RefreshCw, Loader2, ArrowDown, ArrowUp } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Button, Badge, Dialog, Field } from './index.jsx';

/** Ações de branch reutilizadas no topo, no aviso global e na página de PR. */
export function useBranchActions() {
  const { toast, refreshBranch, bump, t, errText } = useStudio();
  const [busy, setBusy] = useState(null);
  const sync = async () => {
    setBusy('sync');
    try { const st = await api('/api/git/sync', { method: 'POST' }); toast(t('toast.synced'), t('toast.synced.d', { branch: st.branch, ref: st.remoteBase }), 'success'); bump(); }
    catch (e) { toast(t('fail.sync'), errText(e), 'error'); }
    finally { setBusy(null); refreshBranch(false); }
  };
  const start = async (title) => {
    setBusy('start');
    try { const r = await api('/api/git/start', { method: 'POST', body: { title } }); toast(t('toast.branchStarted'), t('toast.branchStarted.d', { branch: r.branch, from: r.from }) + (r.carried ? t('toast.branchStarted.carried', { count: r.carried }) : ''), 'success'); bump(); return true; }
    catch (e) { toast(t('fail.branch'), errText(e), 'error'); return false; }
    finally { setBusy(null); refreshBranch(false); }
  };
  return { busy, sync, start };
}

export function StartBranchDialog({ open, onClose, onStart, busy }) {
  const { t } = useStudio();
  const [title, setTitle] = useState('');
  return (
    <Dialog open={open} onClose={onClose} title={t('br.start')}
      footer={<><Button variant="outline" onClick={onClose}>{t('ui.cancel')}</Button><Button icon={busy ? Loader2 : GitBranchPlus} className={busy ? 'is-loading' : ''} disabled={!title.trim() || busy} onClick={async () => { if (await onStart(title)) { setTitle(''); onClose(); } }}>{t('br.dialog.create')}</Button></>}>
      <p className="muted small">{t('br.dialog.d')}</p>
      <Field label={t('br.dialog.field')} id="sb-title" hint={t('br.dialog.hint')}>
        <input id="sb-title" className="input" autoFocus placeholder={t('br.dialog.placeholder')} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && title.trim() && onStart(title).then((ok) => ok && onClose())} />
      </Field>
    </Dialog>
  );
}

/** Chip do topo: branch atual + atrás/à frente da base. */
export function BranchChip() {
  const { branch, t } = useStudio();
  if (!branch?.isRepo || !branch.hasHead) return null;
  return (
    <a href="#/pr" className="branch-chip" title={branch.hasRemoteBase ? t('br.chip', { behind: branch.behind, ahead: branch.ahead, base: branch.remoteBase }) : t('br.noRemote')}>
      <GitBranch size={14} /><code>{branch.branch}</code>
      {branch.behind > 0 && <span className="bc-behind"><ArrowDown size={12} />{branch.behind}</span>}
      {branch.ahead > 0 && <span className="bc-ahead"><ArrowUp size={12} />{branch.ahead}</span>}
    </a>
  );
}

/** Aviso global: editando na base, ou base andou. */
export function BranchBanner() {
  const { branch, t } = useStudio();
  const { busy, sync, start } = useBranchActions();
  const [open, setOpen] = useState(false);
  if (branch?.nestedIn) return (
    <div className="banner banner-danger"><GitBranch size={16} /><span>{t('banner.nested', { parent: branch.nestedIn })}</span></div>
  );
  if (!branch?.isRepo || !branch.hasHead) return null;
  if (branch.onBase) return (
    <div className="banner banner-warning">
      <GitBranch size={16} /><span>{t('banner.onBase', { base: branch.base })}</span>
      <Button size="sm" icon={GitBranchPlus} onClick={() => setOpen(true)}>{t('banner.startBranch')}</Button>
      <StartBranchDialog open={open} onClose={() => setOpen(false)} onStart={start} busy={busy === 'start'} />
    </div>
  );
  if (branch.behind > 0) return (
    <div className="banner banner-info">
      <RefreshCw size={16} /><span>{t('banner.behind', { base: branch.base, count: branch.behind })}</span>
      <Button size="sm" variant="outline" icon={busy === 'sync' ? Loader2 : RefreshCw} className={busy === 'sync' ? 'is-loading' : ''} disabled={Boolean(busy)} onClick={sync}>{t('banner.sync')}</Button>
    </div>
  );
  return null;
}
