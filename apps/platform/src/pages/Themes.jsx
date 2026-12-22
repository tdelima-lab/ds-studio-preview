import { useEffect, useState } from 'react';
import { GitFork, Plus, Undo2, ArrowRight } from 'lucide-react';
import { api, themeStyle } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Badge, Swatch, Button, Dialog, Field, Select, Tabs, Empty, Rich } from '../ui/index.jsx';
import { brandIds, brandOptions } from '../lib/themes.js';
import { isColor } from '../lib/api.js';

const KEY = ['color.bg.canvas', 'color.bg.surface', 'color.text.primary', 'color.text.muted', 'color.border.default', 'color.action.primary.default', 'color.feedback.danger.default', 'color.focus.ring'];

export function ThemePreview({ tokens, compact }) {
  const { t } = useStudio();
  return (
    <div className="preview preview-grid" style={{ ...themeStyle(tokens), display: 'grid', gap: 16 }}>
      <div>
        <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>{t('th.preview.title')}</div>
        <div style={{ color: 'var(--ds-color-text-secondary)', fontSize: 13 }}>{t('th.preview.sub')}</div>
      </div>
      {!compact && <ds-input label={t('th.preview.email')} placeholder={t('th.preview.placeholder')} helper={t('th.preview.helper')} />}
      <div className="row"><ds-button>{t('th.preview.continue')}</ds-button><ds-button variant="secondary">{t('th.preview.back')}</ds-button>{!compact && <ds-button variant="danger" size="sm">{t('th.preview.delete')}</ds-button>}</div>
    </div>
  );
}

export default function Themes() {
  const { config, brand, mode, setBrand, setMode, version, bump, toast, t, errText, reloadConfig } = useStudio();
  const [themes, setThemes] = useState([]);
  const [tree, setTree] = useState([]);
  const [selected, setSelected] = useState(null);
  const [diffMode, setDiffMode] = useState(mode);
  const [diff, setDiff] = useState(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const combos = brandIds(config).flatMap((b) => config.themes.modes.map((m) => ({ brand: b, mode: m })));
    Promise.all(combos.map((c) => api(`/api/theme?brand=${c.brand}&mode=${c.mode}`))).then(setThemes);
    api('/api/themes').then(setTree);
  }, [config, version]);
  // por padrão, mostra a diferença do tema ativo (se for derivado) ou do primeiro derivado
  useEffect(() => {
    if (!tree.length) return;
    setSelected((s) => s ?? (tree.find((x) => x.id === brand && x.extends) ?? tree.find((x) => x.extends))?.id ?? null);
  }, [tree, brand]);
  useEffect(() => { if (selected) api(`/api/themes/${selected}/diff?mode=${diffMode}`).then(setDiff); else setDiff(null); }, [selected, diffMode, version]);

  const byId = Object.fromEntries(tree.map((x) => [x.id, x]));
  const get = (th, n) => th.tokens.find((x) => x.name === n)?.resolved;
  const semantic = themes[0]?.tokens.filter((x) => x.layer === 'semantic' && x.type === 'color' && x.origin?.kind !== 'own').map((x) => x.name) ?? [];

  const revert = async (name) => {
    try { await api(`/api/themes/${selected}/override`, { method: 'DELETE', body: { mode: diffMode, name } }); toast(t('toast.themeReverted'), name, 'success'); bump(); }
    catch (e) { toast(t('fail.generic'), errText(e), 'error'); }
  };

  const node = (x, depth) => (
    <div key={x.id}>
      <div className="tree-row" style={{ paddingLeft: 16 + depth * 24 }} aria-current={selected === x.id}>
        {depth > 0 && <span className="tree-elbow" style={{ left: depth * 24 - 4 }} />}
        <div className="stack" style={{ gap: 2, flex: 1 }}>
          <div className="row" style={{ gap: 8 }}>
            <strong>{x.label ?? x.id}</strong>
            {x.extends ? <Badge icon={GitFork}>{t('th.derivesFrom', { parent: x.extends })}</Badge> : <Badge tone="secondary">{t('th.root')}</Badge>}
            {x.error && <Badge tone="danger">{t(`error.${x.error}`, x.errorParams ?? {})}</Badge>}
            {brand === x.id && <Badge tone="success">{t('th.active')}</Badge>}
          </div>
          <span className="small muted">{x.extends ? t('th.overrides', { n: x.overrides, parent: x.extends }) : t('th.brandTokens', { n: x.overrides })}{x.children.length ? ` · ${t('th.children', { n: x.children.length })}` : ''}</span>
        </div>
        {x.extends && <Button size="sm" variant={selected === x.id ? 'secondary' : 'ghost'} onClick={() => setSelected(x.id)}>{t('th.seeDiff')}</Button>}
        <Button size="sm" variant="outline" onClick={() => setBrand(x.id)} disabled={brand === x.id}>{t('ui.use')}</Button>
      </div>
      {tree.filter((c) => c.extends === x.id).map((c) => node(c, depth + 1))}
    </div>
  );

  return (
    <div className="page">
      <div className="page-header">
        <div><h1>{t('nav.themes')}</h1><p><Rich text={t('th.lead')} /></p></div>
        <Button icon={Plus} onClick={() => setCreating(true)}>{t('th.new')}</Button>
      </div>

      {/* único lugar para escolher o tema do DS em análise (antes ficava no topo e se confundia com o tema da ferramenta) */}
      <Card className="analyzed-theme" title={t('app.dsTheme.analyzed')} description={t('app.dsTheme.analyzed.d')}>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <Field label={t('app.brand')} id="th-brand"><Select id="th-brand" className="input-sm" value={brand} onChange={setBrand} options={brandOptions(config, t)} /></Field>
          <Field label={t('app.mode')} id="th-mode"><Select id="th-mode" className="input-sm" value={mode} onChange={setMode} options={config.themes.modes} /></Field>
        </div>
      </Card>

      <Card title={t('th.tree')} description={t('th.tree.d')} flush>
        <div className="tree">{tree.filter((x) => !x.extends || !byId[x.extends]).map((x) => node(x, 0))}</div>
      </Card>

      {selected && diff && (
        <Card title={<span className="row" style={{ gap: 6 }}><Rich text={t('th.diff.title', { theme: selected, parent: diff.parent })} /></span>}
          description={t('th.diff.d')}
          action={<Tabs value={diffMode} onChange={setDiffMode} items={config.themes.modes.map((m) => ({ value: m, label: m }))} />} flush>
          {diff.changes.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{t('tk.col.token')}</th><th>{diff.parent}</th><th /><th>{selected}</th><th>{t('tk.col.origin')}</th><th style={{ width: 160 }} /></tr></thead>
                <tbody>{diff.changes.map((c) => (
                  <tr key={c.name}>
                    <td><div className="token-name">{c.name}</div><div className="chain">{t(`layer.${c.layer}`)}</div></td>
                    <td><span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{isColor(c.parentResolved) && <Swatch value={c.parentResolved} />}<code className="muted">{String(c.parentResolved ?? '—')}</code></span></td>
                    <td><ArrowRight size={14} className="muted" /></td>
                    <td><span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{isColor(c.resolved) && <Swatch value={c.resolved} />}<code>{String(c.resolved)}</code></span>{c.own && <div className="chain alias">{String(c.value)}</div>}</td>
                    <td>{c.own ? <Badge tone="info">{t('tk.origin.override')}</Badge> : <Badge tone="secondary">{t('th.consequence')}</Badge>}</td>
                    <td style={{ textAlign: 'right' }}>{c.own && <Button size="sm" variant="ghost" icon={Undo2} onClick={() => revert(c.name)}>{t('tk.revert')}</Button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div style={{ padding: '0 24px 20px' }}><Empty icon={GitFork} title={t('th.diff.empty')}>{t('th.diff.empty.d')}</Empty></div>}
        </Card>
      )}

      <div className="grid theme-grid">
        {themes.map((th) => {
          const active = th.brand === brand && th.mode === mode;
          return (
            <Card key={`${th.brand}-${th.mode}`} className="theme-card" aria-current={active} flush>
              <ThemePreview tokens={th.tokens} />
              <div className="card-content row between">
                <div className="stack" style={{ gap: 2 }}>
                  <span className="row" style={{ gap: 6 }}><strong>{th.brand} · {th.mode}</strong>{th.parent && <Badge icon={GitFork}>{th.parent}</Badge>}</span>
                  <code className="muted">[data-brand="{th.brand}"][data-mode="{th.mode}"]</code>
                </div>
                <div className="row" style={{ gap: 4 }}>{KEY.map((k) => <Swatch key={k} value={get(th, k)} />)}</div>
              </div>
              <div className="card-footer">
                <button className={`btn btn-sm ${active ? 'btn-secondary' : 'btn-outline'}`} onClick={() => { setBrand(th.brand); setMode(th.mode); }}>{t(active ? 'th.activeTheme' : 'th.useAsActive')}</button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card title={t('th.matrix')} description={t('th.matrix.d')} flush>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('tk.col.token')}</th>{themes.map((th) => <th key={th.brand + th.mode}>{th.brand} · {th.mode}</th>)}</tr></thead>
            <tbody>{semantic.map((n) => (
              <tr key={n}><td className="token-name">{n}</td>{themes.map((th) => {
                const tok = th.tokens.find((x) => x.name === n);
                return <td key={th.brand + th.mode}><span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><Swatch value={tok?.resolved} /><code>{tok?.resolved}</code>{tok?.origin?.kind === 'own' && th.parent && <Badge tone="info">{t('tk.origin.override')}</Badge>}</span></td>;
              })}</tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      <NewThemeDialog open={creating} onClose={() => setCreating(false)} config={config} defaultParent={brand}
        onCreated={async (id) => { await reloadConfig(); setBrand(id); setSelected(id); bump(); }} toast={toast} t={t} errText={errText} />
    </div>
  );
}

function NewThemeDialog({ open, onClose, config, defaultParent, onCreated, toast, t, errText }) {
  const [form, setForm] = useState({ id: '', label: '', extends: defaultParent });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setForm({ id: '', label: '', extends: defaultParent }); }, [open, defaultParent]);
  const valid = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.id) && form.extends;
  const submit = async () => {
    setBusy(true);
    try { await api('/api/themes', { method: 'POST', body: form }); toast(t('toast.themeCreated'), `${form.id} ← ${form.extends}`, 'success'); onClose(); await onCreated(form.id); }
    catch (e) { toast(t('fail.generic'), errText(e), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title={t('th.new')} footer={<><Button variant="outline" onClick={onClose}>{t('ui.cancel')}</Button><Button disabled={!valid || busy} onClick={submit}>{t('ui.create')}</Button></>}>
      <p className="muted small">{t('th.new.d')}</p>
      <Field label={t('th.new.parent')} id="nt-parent"><Select id="nt-parent" value={form.extends} onChange={(v) => setForm({ ...form, extends: v })} options={brandOptions(config, t)} /></Field>
      <div className="grid grid-2">
        <Field label={t('th.new.id')} id="nt-id" hint={t('th.new.id.hint')}><input id="nt-id" className="input mono" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value.toLowerCase() })} /></Field>
        <Field label={t('tk.new.name')} id="nt-label" hint={t('ui.optional')}><input id="nt-label" className="input" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}
