import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, RefreshCw, Upload, Plug, Check, X, FileJson, ChevronRight } from 'lucide-react';
import { api, isColor } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Button, Badge, Alert, DiffKind, BumpBadge, Empty, Swatch, Switch, Rich, Select, Skeleton, SkeletonGate } from '../ui/index.jsx';

const Val = ({ v }) => (v === undefined ? <span className="muted">—</span> : <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{isColor(v) && <Swatch value={v} />}<code className={String(v).startsWith('{') ? 'alias' : ''}>{String(v)}</code></span>);

export default function FigmaSync() {
  const { figma, config, toast, bump, t, errText, ago, issueText, reloadConfig } = useStudio();
  const [selected, setSelected] = useState(null);
  const [keepRemoved, setKeepRemoved] = useState(true);
  const [busy, setBusy] = useState(false);
  const pending = figma.pending;
  const rows = useMemo(() => (pending?.diff ?? []).filter((c) => !(keepRemoved && c.kind === 'removed')), [pending, keepRemoved]);
  const sel = selected ?? new Set(rows.map((c) => `${c.file}::${c.name}`));

  const request = async (kind) => {
    await api('/api/figma/request', { method: 'POST', body: { kind } });
    toast(t(kind === 'pull' ? 'toast.figmaPull' : 'toast.figmaPush'), t(figma.connected ? 'toast.figmaSoon' : 'toast.figmaOpenPlugin'));
  };
  const apply = async () => {
    setBusy(true);
    try {
      const r = await api('/api/figma/apply', { method: 'POST', body: { keepRemoved, names: [...sel] } });
      toast(t('toast.figmaApplied'), t('toast.figmaApplied.d', { count: r.files.length }), 'success');
      setSelected(null); bump();
    } catch (e) { toast(t('fail.figmaApply'), errText(e), 'error'); } finally { setBusy(false); }
  };
  const decide = async (name, action, layer) => {
    try {
      await api('/api/figma/collections', { method: 'POST', body: { name, action, layer } });
      toast(t(`fg.col.done.${action}`, { name }), action === 'map' ? t('fg.col.done.map.d') : '', 'success');
      setSelected(null); reloadConfig?.(); bump();
    } catch (e) { toast(t('fail.generic'), errText(e), 'error'); }
  };
  const discard = async () => { await api('/api/figma/pending', { method: 'DELETE' }); setSelected(null); };
  const toggle = (k) => { const n = new Set(sel); n.has(k) ? n.delete(k) : n.add(k); setSelected(n); };

  return (
    <div className="page">
      <div className="page-header">
        <div><h1>{t('nav.figma')}</h1><p>{t('fg.lead')}</p></div>
        <div className="row">
          <Button variant="outline" icon={Download} onClick={() => request('pull')}>{t('fg.pull')}</Button>
          <Button icon={Upload} onClick={() => request('push')}>{t('fg.push')}</Button>
        </div>
      </div>

      <div className="grid grid-3">
        <Card title={t('fg.plugin')} action={<Badge tone={figma.connected ? 'success' : 'danger'} dot={figma.connected ? 'on' : 'off'}>{t(figma.connected ? 'fg.connected' : 'fg.disconnected')}</Badge>}>
          <div className="stack small">
            <div className="row between"><span className="muted">{t('fg.file')}</span><span>{figma.plugin?.fileName ?? '—'}</span></div>
            <div className="row between"><span className="muted">{t('fg.user')}</span><span>{figma.plugin?.user ?? '—'}</span></div>
            <div className="row between"><span className="muted">{t('fg.lastPing')}</span><span>{figma.lastPing ? ago(new Date(figma.lastPing).toISOString()) : '—'}</span></div>
            <div className="row between"><span className="muted">{t('fg.queue')}</span><span>{figma.queue?.length ?? 0}</span></div>
          </div>
        </Card>
        <Card title={t('fg.lastPush')} description={figma.lastPush ? ago(figma.lastPush.at) : t('fg.lastPush.none')}>
          {figma.lastPush ? (
            <div className="row"><Badge tone="success">{t('fg.created', { n: figma.lastPush.created })}</Badge><Badge tone="info">{t('fg.updated', { n: figma.lastPush.updated })}</Badge>{figma.lastPush.errors?.length > 0 && <Badge tone="danger">{t('fg.errors', { n: figma.lastPush.errors.length })}</Badge>}</div>
          ) : <p className="muted small">{t('fg.lastPush.hint')}</p>}
        </Card>
        <Card title={t('fg.install')} description={t('fg.install.d')}>
          <ol className="small stack" style={{ paddingLeft: 18, margin: 0 }}>
            <li><Rich text={t('fg.install.1')} /></li>
            <li><Rich text={t('fg.install.2')} /></li>
            <li><Rich text={t('fg.install.3')} /></li>
            <li><Rich text={t('fg.install.4')} /></li>
          </ol>
          <PairingCode />
        </Card>
      </div>

      <Card title={t('fg.review')} description={pending ? t('fg.review.received', { ago: ago(pending.receivedAt), collections: pending.stats.collections, variables: pending.stats.variables }) : t('fg.review.none')}
        action={pending && <div className="row"><BumpBadge bump={pending.bump.bump} /><span className="row small muted"><Switch checked={keepRemoved} onChange={(v) => { setKeepRemoved(v); setSelected(null); }} label={t('fg.ignoreRemovals')} />{t('fg.ignoreRemovals')}</span></div>} flush={Boolean(pending)}>
        {!pending ? (
          <Empty icon={Plug} title={t('fg.empty')}>{t('fg.empty.d')}</Empty>
        ) : (
          <>
            {pending.warnings.filter((w) => w.code !== 'figma-collection-unmapped').map((w) => <div key={w.message ?? w} style={{ padding: '0 24px 12px' }}><Alert tone="warning" title={typeof w === 'string' ? w : issueText({ rule: w.code, params: w.params, message: w.message })} /></div>)}
            {rows.length === 0 && !(pending.unmapped?.length) ? <div style={{ padding: 24 }}><Alert tone="success" title={t('fg.equal')} /></div> : (
              <ReviewTree pending={pending} rows={rows} sel={sel} setSelected={setSelected} toggle={toggle} onDecide={decide} />
            )}
          </>
        )}
        {pending && <footer className="card-footer" style={{ paddingTop: 16 }}><Button icon={Check} disabled={busy || !sel.size} onClick={apply}>{t('fg.apply', { n: sel.size })}</Button><Button variant="ghost" icon={X} onClick={discard}>{t('fg.discard')}</Button></footer>}
      </Card>

      <Card title={t('fg.mapping')} description={t('fg.mapping.d')} flush>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('fg.mapping.collection')}</th><th>{t('fg.mapping.mode')}</th><th>{t('fg.mapping.file')}</th></tr></thead>
            <tbody>{config.figma.collections.flatMap((c) => Object.entries(c.modes).map(([m, f], i) => (
              <tr key={c.name + m}><td>{i === 0 && <b>{c.name}</b>}</td><td><Badge>{m}</Badge></td><td><span className="row" style={{ gap: 6 }}><FileJson size={14} className="muted" /><code>{f}{f.endsWith('/') ? t('fg.mapping.group') : ''}</code></span></td></tr>
            )))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/** Código que liga o plugin a este servidor. O pareamento é da máquina (.dsp), não do design system. */
function PairingCode() {
  const { t, toast, errText } = useStudio();
  const [code, setCode] = useState(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/api/figma/pairing').then((r) => setCode(r.code)).catch(() => setCode(null)); }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); toast(t('fg.pair.copied'), t('fg.pair.copied.d'), 'success'); } catch (e) { toast(t('fail.generic'), errText(e), 'error'); }
  };
  const renew = async () => {
    setBusy(true);
    try { setCode((await api('/api/figma/pairing', { method: 'POST' })).code); toast(t('fg.pair.renewed'), t('fg.pair.renewed.d'), 'success'); } catch (e) { toast(t('fail.generic'), errText(e), 'error'); } finally { setBusy(false); }
  };
  if (code === null) return null;
  return (
    <div className="pairing">
      <span className="small muted">{t('fg.pair')}</span>
      {code === undefined ? <SkeletonGate><Skeleton w={132} h={24} /></SkeletonGate> : <code className="pairing-code">{code}</code>}
      <div className="row pairing-actions">
        <Button variant="outline" size="sm" icon={Copy} disabled={!code} onClick={copy}>{t('fg.pair.copy')}</Button>
        <Button variant="outline" size="sm" icon={RefreshCw} disabled={!code || busy} onClick={renew}>{t('fg.pair.renew')}</Button>
      </div>
      <p className="small muted">{t('fg.pair.d')}</p>
    </div>
  );
}

// Até 60 mudanças, tudo aberto; acima disso, só o que pede decisão (coleções sem mapeamento).
function initialOpen(groups, count) {
  if (count > 60) return new Set(groups.filter((g) => g.status === 'unmapped').map((g) => g.name));
  return new Set(groups.map((g) => g.name));
}

/**
 * Revisão em árvore: coleção do Figma → modo → tokens. Cada coleção diz o que é (mapeada, sem mapeamento,
 * ignorada, sem mudanças), quantas mudanças traz e para onde vai. Com muitas linhas, começa recolhida.
 */
function ReviewTree({ pending, rows, sel, setSelected, toggle, onDecide }) {
  const { t } = useStudio();
  const [layers, setLayers] = useState({});
  const groups = useMemo(() => {
    const byCol = new Map((pending.collections ?? []).map((c) => [c.name, { ...c, rows: [] }]));
    const orphan = { name: null, modes: [], rows: [] };
    for (const r of rows) (byCol.get(r.collection) ?? orphan).rows.push(r);
    const list = [...byCol.values()].map((g) => ({
      ...g,
      status: pending.unmapped?.some((u) => u.name === g.name) ? 'unmapped' : pending.ignored?.includes(g.name) ? 'ignored' : g.rows.length ? 'changes' : 'same',
      unmapped: pending.unmapped?.find((u) => u.name === g.name),
    }));
    if (orphan.rows.length) list.push({ ...orphan, status: 'changes' });
    return list;
  }, [pending, rows]);
  const [open, setOpen] = useState(() => initialOpen(groups, rows.length));
  const flip = (name) => { const n = new Set(open); n.has(name) ? n.delete(name) : n.add(name); setOpen(n); };
  const keyOf = (c) => `${c.file}::${c.name}`;
  const setGroup = (list, on) => { const n = new Set(sel); for (const c of list) on ? n.add(keyOf(c)) : n.delete(keyOf(c)); setSelected(n); };
  const options = (c) => (c.modes.length > 1
    ? [{ value: 'semantic', label: t('tk.layer.semantic') }]
    : [{ value: 'foundation', label: t('tk.layer.foundation') }, { value: 'primitives', label: t('tk.layer.primitives') }, { value: 'components', label: t('tk.layer.components') }, { value: 'other', label: t('fg.col.other') }]);
  const status = { changes: ['info', 'fg.tree.changes'], same: ['secondary', 'fg.tree.same'], unmapped: ['warning', 'fg.tree.unmapped'], ignored: ['secondary', 'fg.tree.ignored'] };
  const row = (c, depth) => { const k = keyOf(c); return (
    <tr key={k}><td style={{ paddingLeft: 16 + depth * 20 }}><input type="checkbox" className="checkbox" checked={sel.has(k)} onChange={() => toggle(k)} aria-label={t('fg.select', { name: c.name })} /></td>
      <td><DiffKind kind={c.kind} /></td><td><div className="token-name">{c.name}</div><div className="chain">{c.file}</div></td><td><Badge tone="secondary">{t(`layer.${c.layer}`)}</Badge></td><td><Val v={c.before} /></td><td><Val v={c.after} /></td></tr>); };
  const tri = (list) => { const n = list.filter((c) => sel.has(keyOf(c))).length; return { checked: n === list.length && n > 0, indeterminate: n > 0 && n < list.length }; };
  return (
    <div className="table-wrap">
      <div className="row between" style={{ padding: '0 24px 8px' }}>
        <span className="small muted">{t('fg.tree.summary', { cols: groups.filter((g) => g.name).length, n: rows.length })}</span>
        <span className="row" style={{ gap: 4 }}>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(new Set(groups.map((g) => g.name)))}>{t('fg.tree.expandAll')}</button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(new Set())}>{t('fg.tree.collapseAll')}</button>
        </span>
      </div>
      <div className="table-wrap">
        <table className="table tree-table">
          <thead><tr><th><input type="checkbox" className="checkbox" aria-label={t('fg.selectAll')} checked={sel.size === rows.length && rows.length > 0} onChange={(e) => setSelected(e.target.checked ? null : new Set())} /></th><th>{t('fg.col.change')}</th><th>{t('fg.col.token')}</th><th>{t('fg.col.layer')}</th><th>{t('fg.col.repo')}</th><th>{t('fg.col.figma')}</th></tr></thead>
          <tbody>{groups.map((g) => {
            const isOpen = open.has(g.name);
            const [tone, label] = status[g.status];
            const modes = g.modes.length > 1 ? g.modes : null;
            const t3 = tri(g.rows);
            const files = [...new Set(g.rows.map((c) => c.file.replace(/\/[^/]+\.json$/, '/')))];
            return [
              <tr key={`g-${g.name}`} className="tree-group">
                <td>{g.rows.length > 0 && <input type="checkbox" className="checkbox" checked={t3.checked} ref={(el) => { if (el) el.indeterminate = t3.indeterminate; }} onChange={(e) => setGroup(g.rows, e.target.checked)} aria-label={t('fg.tree.selectGroup', { name: g.name ?? t('fg.tree.orphan') })} />}</td>
                <td colSpan={5}>
                  <button type="button" className="tree-toggle" aria-expanded={isOpen} onClick={() => flip(g.name)}>
                    <ChevronRight size={14} className="tree-chevron" aria-hidden />
                    <span className="tree-name">{g.name ?? t('fg.tree.orphan')}</span>
                    <Badge tone={tone}>{t(label, { n: g.rows.length })}</Badge>
                    {g.name && <span className="small muted">{t('fg.tree.meta', { vars: g.variables, modes: g.modes.join(', ') })}</span>}
                    {files.length > 0 && <span className="small muted">→ {files.map((f) => <code key={f} style={{ marginRight: 6 }}>{f}</code>)}</span>}
                  </button>
                </td>
              </tr>,
              isOpen && g.status === 'unmapped' && (
                <tr key={`u-${g.name}`} className="tree-detail"><td /><td colSpan={5}>
                  <div className="stack" style={{ gap: 8, paddingLeft: 20 }}>
                    <div className="small">{t('fg.col.summary', { n: g.unmapped.variables, modes: g.unmapped.modes.join(', '), types: Object.entries(g.unmapped.types).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(', ') })}</div>
                    <div className="row small" style={{ gap: 6 }}>{(g.unmapped.names ?? g.unmapped.sample).map((n) => <code key={n}>{n}</code>)}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="small muted">{t('fg.col.mapTo')}</span>
                      <div style={{ width: 220 }}><Select className="input-sm" value={layers[g.name] ?? options(g)[0].value} onChange={(v) => setLayers({ ...layers, [g.name]: v })} options={options(g)} aria-label={t('fg.col.mapTo')} /></div>
                      <Button size="sm" onClick={() => onDecide(g.name, 'map', layers[g.name] ?? options(g)[0].value)}>{t('fg.col.map')}</Button>
                      <Button size="sm" variant="ghost" onClick={() => onDecide(g.name, 'ignore')}>{t('fg.col.ignore')}</Button>
                    </div>
                  </div>
                </td></tr>
              ),
              isOpen && g.status === 'ignored' && (
                <tr key={`i-${g.name}`} className="tree-detail"><td /><td colSpan={5}>
                  <div className="row small muted" style={{ gap: 8, paddingLeft: 20 }}>{t('fg.tree.ignored.d')}<button type="button" className="btn btn-sm btn-ghost" onClick={() => onDecide(g.name, 'unignore')}>{t('fg.col.unignore')}</button></div>
                </td></tr>
              ),
              isOpen && g.status === 'same' && (
                <tr key={`s-${g.name}`} className="tree-detail"><td /><td colSpan={5}><span className="small muted" style={{ paddingLeft: 20 }}>{t('fg.tree.same.d')}</span></td></tr>
              ),
              ...(isOpen && g.rows.length ? (modes
                ? modes.flatMap((m) => {
                    const list = g.rows.filter((c) => c.mode === m);
                    if (!list.length) return [];
                    const tm = tri(list);
                    return [
                      <tr key={`m-${g.name}-${m}`} className="tree-mode"><td style={{ paddingLeft: 36 }}><input type="checkbox" className="checkbox" checked={tm.checked} ref={(el) => { if (el) el.indeterminate = tm.indeterminate; }} onChange={(e) => setGroup(list, e.target.checked)} aria-label={t('fg.tree.selectGroup', { name: `${g.name} · ${m}` })} /></td><td colSpan={5}><span className="tree-mode-name">{t('fg.tree.mode', { mode: m })}</span> <span className="small muted">{t('fg.tree.changes', { n: list.length })}</span></td></tr>,
                      ...list.map((c) => row(c, 2)),
                    ];
                  })
                : g.rows.map((c) => row(c, 1))) : []),
            ];
          })}</tbody>
        </table>
      </div>
    </div>
  );
}
