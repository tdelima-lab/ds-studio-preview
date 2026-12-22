import { useEffect, useMemo, useState } from 'react';
import { Copy, ShieldCheck, ShieldAlert, ArrowRight, Component as ComponentIcon } from 'lucide-react';
import { api, themeStyle, isColor } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Badge, Tabs, Swatch, ContrastBadge, Select, Switch, Button, Rich, Empty, PageSkeleton, ActiveThemeChip } from '../ui/index.jsx';
import { navigate } from '../App.jsx';
import { brandIds } from '../lib/themes.js';

const label = (combo) => Object.values(combo).join(' · ') || 'padrão';

function Live({ meta, attrs, children }) {
  const Tag = meta.tag;
  return <Tag {...(meta.baseAttrs ?? {})} {...attrs}>{children}</Tag>;
}

function TokenValue({ row, theme, onSave }) {
  const { t: tr } = useStudio();
  const t = theme.find((x) => x.name === row.token);
  const [v, setV] = useState(String(t?.value ?? ''));
  useEffect(() => setV(String(t?.value ?? '')), [t?.value]);
  if (!t) return <Badge tone="danger">{tr('cp.missing')}</Badge>;
  return <input className="input input-sm mono alias" style={{ minWidth: 240 }} list="comp-suggestions" value={v} aria-label={tr('tk.valueOf', { name: row.token })}
    onChange={(e) => setV(e.target.value)} onBlur={() => v !== String(t.value) && onSave(t, v)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}

export default function Components({ params }) {
  const { theme, brand, mode, version, toast, bump, config, t: tr, errText } = useStudio();
  const [data, setData] = useState(undefined); // undefined = carregando; [] = o DS não tem componentes
  const [allThemes, setAllThemes] = useState([]);
  const name = params?.[0];
  useEffect(() => { api(`/api/components?brand=${brand}&mode=${mode}`).then(setData).catch(() => setData([])); }, [brand, mode, version]);
  useEffect(() => {
    const combos = brandIds(config).flatMap((b) => config.themes.modes.map((m) => ({ b, m })));
    Promise.all(combos.map(({ b, m }) => api(`/api/components?brand=${b}&mode=${m}`).then((r) => ({ id: `${b} · ${m}`, r })))).then(setAllThemes);
  }, [config, version]);

  const current = data?.find((d) => d.meta.name.toLowerCase() === name) ?? data?.[0];
  const [sel, setSel] = useState({ v: 0, s: 'default' });
  const [play, setPlay] = useState({});
  useEffect(() => { setSel({ v: 0, s: 'default' }); setPlay({}); }, [current?.meta.name]);
  const style = useMemo(() => themeStyle(theme), [theme]);
  // Nunca em branco: enquanto carrega, skeleton; sem componentes (ex.: acesso direto pela URL), explica e aponta o caminho
  if (data === undefined) return <PageSkeleton />;
  if (!current) return (
    <div className="page">
      <div className="page-header"><div><h1>{tr('nav.components')}</h1></div></div>
      <Empty icon={ComponentIcon} title={tr('cp.empty')}>
        <div className="stack" style={{ gap: 12, justifyItems: 'center' }}>
          <span style={{ maxWidth: '56ch' }}><Rich text={tr('cp.empty.d')} /></span>
          <Button variant="outline" size="sm" onClick={() => navigate('tokens')}>{tr('cp.empty.go')}<ArrowRight size={14} /></Button>
        </div>
      </Empty>
    </div>
  );
  const { meta, spec } = current;
  const variant = spec[sel.v] ?? spec[0];
  const state = variant.states.find((s) => s.id === sel.s) ?? variant.states[0];
  const fails = spec.flatMap((v) => v.states.flatMap((s) => s.rows.filter((r) => r.contrast && !r.contrast.pass)));

  const save = async (t, value) => {
    try { await api('/api/tokens/value', { method: 'PUT', body: { file: t.file, name: t.name, value } }); toast(tr('toast.componentTokenUpdated'), `${t.name} → ${value}`, 'success'); bump(); }
    catch (e) { toast(tr('fail.token'), errText(e), 'error'); }
  };

  const enumProps = meta.props.filter((p) => p.type === 'enum' && p.name !== 'force-state');
  const playAttrs = Object.fromEntries(Object.entries(play).filter(([, v]) => v !== '' && v !== false).map(([k, v]) => [k, v === true ? '' : v]));
  const snippet = `<${meta.tag}${Object.entries(playAttrs).map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${v}"`)).join('')}>${meta.tag === 'ds-button' ? (play.label ?? tr('cp.sample.save')) : ''}</${meta.tag}>`;

  return (
    <div className="page">
      <datalist id="comp-suggestions">{theme.filter((t) => ['semantic', 'foundation'].includes(t.layer)).map((t) => <option key={t.name} value={`{${t.name}}`} />)}</datalist>
      <div className="row between">
        <Tabs value={meta.name.toLowerCase()} onChange={(v) => navigate(`components/${v}`)} items={data.map((d) => ({ value: d.meta.name.toLowerCase(), label: d.meta.name }))} />
        <ActiveThemeChip />
      </div>
      <div className="page-header">
        <div>
          <div className="row"><h1>{meta.name}</h1><Badge>{`<${meta.tag}>`}</Badge><Badge tone="info">{meta.status}</Badge>
            {fails.length ? <Badge tone="danger" icon={ShieldAlert}>{tr('cp.contrastFails', { n: fails.length })}</Badge> : <Badge tone="success" icon={ShieldCheck}>WCAG 2.2 AA</Badge>}</div>
          <p>{meta.description}</p>
        </div>
      </div>

      <Card title={tr('cp.states')} description={tr('cp.states.d')}>
        <div className="preview preview-grid" style={{ ...style, padding: 8, overflowX: 'auto' }}>
          <table className="state-matrix">
            <thead><tr><th />{meta.states.map((s) => <th key={s.id}>{s.label}<div style={{ fontWeight: 400, opacity: 0.8 }}>{s.trigger}</div></th>)}</tr></thead>
            <tbody>{spec.map((v, vi) => (
              <tr key={vi}><th>{label(v.combo)}</th>
                {v.states.map((s) => (
                  <td key={s.id}><div role="button" tabIndex={0} className="state-cell" aria-pressed={sel.v === vi && sel.s === s.id} onClick={() => setSel({ v: vi, s: s.id })} onKeyDown={(e) => e.key === 'Enter' && setSel({ v: vi, s: s.id })}>
                    <Live meta={meta} attrs={{ ...v.combo, ...s.attrs }}>{meta.tag === 'ds-button' ? tr('cp.sample.button') : null}</Live>
                  </div></td>
                ))}
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      <Card title={<span>{tr('nav.tokens')} · {label(variant.combo)} <ArrowRight size={14} style={{ verticalAlign: -2 }} /> {state.label}</span>}
        description={tr('cp.tokens.d')} flush>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{tr('cp.col.part')}</th><th>{tr('cp.col.property')}</th><th>{tr('tk.col.token')}</th><th>{tr('cp.col.reference')}</th><th>{tr('tk.col.value')}</th><th>{tr('cp.col.contrast')}</th></tr></thead>
            <tbody>{state.rows.map((r) => (
              <tr key={r.part}>
                <td><b>{r.part}</b></td>
                <td><code>{r.property}</code></td>
                <td><div className="token-name">{r.token}</div><div className="chain">{r.cssVar}</div></td>
                <td><TokenValue row={r} theme={theme} onSave={save} /><div className="chain" style={{ marginTop: 4 }}>{r.chain.join(' → ')}</div></td>
                <td><span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{isColor(r.resolved) && <Swatch value={r.resolved} />}<code>{String(r.resolved)}</code></span></td>
                <td><ContrastBadge c={r.contrast} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-2">
        <Card title={tr('cp.playground')} description={tr('cp.playground.d')}>
          <div className="stack" style={{ gap: 16 }}>
            <div className="preview" style={{ ...style, display: 'grid', placeItems: 'center', minHeight: 120 }}>
              <Live meta={meta} attrs={playAttrs}>{meta.tag === 'ds-button' ? (play.label ?? tr('cp.sample.save')) : null}</Live>
            </div>
            <div className="grid grid-2">
              {enumProps.map((p) => (
                <div className="field" key={p.name}><label>{p.name}</label><Select className="input-sm" value={play[p.name] ?? p.default ?? ''} onChange={(v) => setPlay({ ...play, [p.name]: v })} options={p.default ? p.values : ['', ...p.values]} /></div>
              ))}
              {meta.props.filter((p) => p.type === 'boolean').map((p) => (
                <div className="field" key={p.name}><label>{p.name}</label><Switch checked={Boolean(play[p.name])} onChange={(v) => setPlay({ ...play, [p.name]: v })} label={p.name} /></div>
              ))}
              {meta.props.filter((p) => p.type === 'string').slice(0, 2).map((p) => (
                <div className="field" key={p.name}><label>{p.name}</label><input className="input input-sm" value={play[p.name] ?? ''} onChange={(e) => setPlay({ ...play, [p.name]: e.target.value })} /></div>
              ))}
            </div>
            <div className="row between"><code className="small">{snippet}</code><Button variant="ghost" size="sm" icon={Copy} aria-label={tr('cp.copyCode')} onClick={() => { navigator.clipboard?.writeText(snippet); toast(tr('toast.codeCopied'), undefined, 'success'); }} /></div>
          </div>
        </Card>
        <div className="stack" style={{ gap: 16 }}>
          <Card title={tr('cp.a11y')} description={tr('cp.a11y.d')} flush>
            <div className="table-wrap">
              <table className="table">
                <tbody>{allThemes.map(({ id, r }) => {
                  const c = r.find((d) => d.meta.name === meta.name);
                  const f = c?.spec.flatMap((v) => v.states.flatMap((s) => s.rows.filter((x) => x.contrast && !x.contrast.pass).map((x) => `${label(v.combo)} ${s.label}: ${x.part} ${x.contrast.ratio}:1`))) ?? [];
                  return <tr key={id}><td><b>{id}</b></td><td>{f.length ? <div className="stack" style={{ gap: 2 }}><Badge tone="danger">{tr('cp.fails', { n: f.length })}</Badge>{f.slice(0, 3).map((x) => <span key={x} className="small muted">{x}</span>)}</div> : <Badge tone="success" icon={ShieldCheck}>AA</Badge>}</td></tr>;
                })}</tbody>
              </table>
            </div>
          </Card>
          <Card title={tr('cp.props')} flush>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{tr('cp.col.prop')}</th><th>{tr('tk.col.type')}</th><th>{tr('cp.col.values')}</th></tr></thead>
                <tbody>{meta.props.map((p) => <tr key={p.name}><td><code>{p.name}</code></td><td>{p.type}</td><td className="small muted">{p.values?.join(', ') ?? p.doc ?? '—'}{p.default !== undefined && <> · {tr('cp.default')} <code>{String(p.default)}</code></>}</td></tr>)}</tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
