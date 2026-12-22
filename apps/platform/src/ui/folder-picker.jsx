import { useEffect, useState } from 'react';
import { FolderOpen, Folder, ArrowUp, Loader2, MonitorUp, Package, Boxes, GitBranch } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Button, Badge, Dialog } from './index.jsx';

/**
 * Campo de pasta com navegador: o caminho pode ser digitado ou escolhido.
 * Quem navega é o servidor local (só nomes de pastas). No macOS, o seletor do sistema também está disponível.
 */
export function FolderField({ id, value, onChange, placeholder, onEnter, disabled }) {
  const { t } = useStudio();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
        <input id={id} className="input mono" placeholder={placeholder} value={value} disabled={disabled}
          onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && value.trim() && onEnter?.()} />
        <Button variant="outline" icon={FolderOpen} disabled={disabled} onClick={() => setOpen(true)}>{t('fp.browse')}</Button>
      </div>
      <FolderPickerDialog open={open} start={value} onClose={() => setOpen(false)} onPick={(p) => { onChange(p); setOpen(false); }} />
    </>
  );
}

export function FolderPickerDialog({ open, start, onClose, onPick }) {
  const { t, errText, toast } = useStudio();
  const [dir, setDir] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [native, setNative] = useState(false);
  const [error, setError] = useState(null);

  const go = async (p) => {
    setLoading(true); setError(null); setSelected(null);
    try { setDir(await api(`/api/fs/dirs?path=${encodeURIComponent(p ?? '')}`)); }
    catch (e) { setError(errText(e)); if (!dir) setDir(await api('/api/fs/dirs').catch(() => null)); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (open) go(start || ''); }, [open]); // eslint-disable-line

  const pickNative = async () => {
    setNative(true);
    try {
      const r = await api('/api/fs/pick-native', { method: 'POST', body: { prompt: t('fp.nativePrompt'), start: dir?.path } });
      if (r.path) onPick(r.path);
    } catch (e) { toast(t('fail.generic'), errText(e), 'error'); }
    finally { setNative(false); }
  };

  const target = selected ?? dir?.path;
  return (
    <Dialog open={open} onClose={onClose} title={t('fp.title')}
      footer={<>
        {dir?.native && <Button variant="ghost" icon={native ? Loader2 : MonitorUp} className={native ? 'is-loading' : ''} disabled={native} onClick={pickNative} style={{ marginRight: 'auto' }}>{t('fp.native')}</Button>}
        <Button variant="outline" onClick={onClose}>{t('ui.cancel')}</Button>
        <Button disabled={!target} onClick={() => onPick(target)}>{t('fp.use')}</Button>
      </>}>
      <div className="stack" style={{ gap: 10 }}>
        {dir && (
          <div className="row" style={{ gap: 6 }}>
            {dir.shortcuts.map((s) => <button key={s.id} type="button" className="btn btn-sm btn-ghost" onClick={() => go(s.path)}>{t(`fp.short.${s.id}`)}</button>)}
          </div>
        )}
        <div className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
          <Button variant="outline" size="sm" icon={ArrowUp} aria-label={t('fp.up')} disabled={!dir?.parent || loading} onClick={() => go(dir.parent)} />
          <code className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{dir?.label ?? '…'}</code>
          {loading && <Loader2 size={14} className="spin" />}
        </div>
        {error && <div className="small" style={{ color: 'var(--destructive)' }}>{error}</div>}
        <div className="folder-list" role="listbox" aria-label={t('fp.title')}>
          {dir?.entries.length === 0 && <div className="small muted" style={{ padding: 12 }}>{t('fp.empty')}</div>}
          {dir?.entries.map((e) => (
            <div key={e.path} role="option" tabIndex={0} aria-selected={selected === e.path} className="folder-row"
              onClick={() => setSelected(e.path)} onDoubleClick={() => go(e.path)}
              onKeyDown={(k) => { if (k.key === 'Enter') go(e.path); if (k.key === ' ') { k.preventDefault(); setSelected(e.path); } }}>
              <Folder size={15} aria-hidden /><span className="folder-name">{e.name}</span>
              <span className="row" style={{ gap: 4, marginLeft: 'auto' }}>
                {e.workspace && <Badge tone="success" icon={Boxes}>{t('fp.badge.workspace')}</Badge>}
                {e.package && <Badge icon={Package}>package.json</Badge>}
                {e.git && <Badge icon={GitBranch}>git</Badge>}
              </span>
            </div>
          ))}
        </div>
        <div className="small muted">{dir?.truncated ? t('fp.truncated') : t('fp.hint')}{dir?.styles ? ` ${t('fp.styles', { n: dir.styles })}` : ''}</div>
      </div>
    </Dialog>
  );
}
