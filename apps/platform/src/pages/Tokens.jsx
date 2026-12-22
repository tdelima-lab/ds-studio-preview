import { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Trash2, Link2, AlertCircle, AlertTriangle, GitFork, Undo2 } from 'lucide-react';
import { normalizeBrands } from '../lib/themes.js';
import { api, isColor } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Tabs, Badge, Button, Swatch, Dialog, Field, Select, Alert, Rich, useTabThumb, ActiveThemeChip } from '../ui/index.jsx';
import { useStudio as useI18n } from '../lib/store.jsx';
import { SuggestionTag } from './Diagnostics.jsx';

// Problema de validação vale para o tema ativo quando não é de outro tema (alias e contraste dizem de qual tema são).
const themeOfIssue = (i) => i.params?.theme ?? (typeof i.params?.where === 'string' ? i.params.where.split(' — ').pop() : null);
const ISSUE_FILTERS = ['all', 'error', 'warning'];
const MAX_ISSUES = 3;
// Mensagens que propõem uma troca (alias) levam o selo "Sugestão": quem decide é a pessoa.
const SUGGESTS = new Set(['brand-raw-existing', 'brand-raw-near', 'semantic-raw-existing', 'semantic-raw-near', 'theme-same-as-parent']);

function IssueList({ issues }) {
  const { issueText, t } = useI18n();
  // O mesmo problema em vários arquivos (ex.: light.json e dark.json) é uma linha só, com a contagem de arquivos.
  const merged = [];
  for (const i of issues) {
    const text = issueText(i).replace(/^`[^`]+`:\s*/, ''); // a mensagem começa com o nome do token; aqui ele já está logo acima
    const hit = merged.find((m) => m.level === i.level && m.text === text);
    if (hit) { if (i.file && !hit.files.includes(i.file)) hit.files.push(i.file); } else merged.push({ level: i.level, text, files: i.file ? [i.file] : [], suggest: SUGGESTS.has(i.rule) });
  }
  const shown = merged.slice(0, MAX_ISSUES);
  return (
    <ul className="issue-list">
      {shown.map((i, k) => {
        const Icon = i.level === 'error' ? AlertCircle : AlertTriangle;
        return (
          <li key={k} className={`issue-line ${i.level}`} title={i.files.join('\n') || undefined}>
            <Icon size={12} aria-hidden /><span className="sr-only">{t(i.level === 'error' ? 'tk.issue.error' : 'tk.issue.warning')}: </span>
            <span><Rich text={i.text} />{i.files.length > 1 && <span className="issue-files"> · {t('tk.issue.files', { n: i.files.length })}</span>}{i.suggest && <> <SuggestionTag /></>}</span>
          </li>
        );
      })}
      {merged.length > MAX_ISSUES && <li className="issue-line more">{t('tk.issue.more', { n: merged.length - MAX_ISSUES })}</li>}
    </ul>
  );
}

const LAYERS = [
  { value: 'primitives', label: 'tk.layer.primitives', hint: 'tk.layer.primitives.hint' },
  { value: 'brand', label: 'tk.layer.brand', hint: 'tk.layer.brand.hint' },
  { value: 'foundation', label: 'tk.layer.foundation', hint: 'tk.layer.foundation.hint' },
  { value: 'semantic', label: 'tk.layer.semantic', hint: 'tk.layer.semantic.hint' },
  { value: 'components', label: 'tk.layer.components', hint: 'tk.layer.components.hint' },
];
const TYPES = ['color', 'dimension', 'fontWeight', 'fontFamily', 'number'];

function ValueEditor({ token, onSave, disabled }) {
  const { t } = useI18n();
  const [v, setV] = useState(String(token.value));
  useEffect(() => setV(String(token.value)), [token.value]);
  const dirty = v !== String(token.value);
  const commit = () => { if (dirty) onSave(token.type === 'fontWeight' || token.type === 'number' ? (isNaN(Number(v)) ? v : Number(v)) : v); };
  return (
    <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
      {token.type === 'color' && !v.startsWith('{') && <input type="color" aria-label={t('tk.colorOf', { name: token.name })} value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} onChange={(e) => setV(e.target.value.toUpperCase())} onBlur={commit} disabled={disabled} style={{ width: 28, height: 28, padding: 0, border: 0, background: 'none' }} />}
      <input className={`input input-sm mono ${v.startsWith('{') ? 'alias' : ''}`} style={{ minWidth: 220, borderColor: dirty ? 'var(--warning)' : undefined }} value={v} list="token-suggestions"
        onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setV(String(token.value)); }} disabled={disabled} aria-label={t('tk.valueOf', { name: token.name })} />
    </div>
  );
}

export default function Tokens({ params = [] }) {
  const { theme, bump, toast, brand, mode, t: tr, errText, config, tokenError, version } = useStudio();
  const parent = normalizeBrands(config).find((b) => b.id === brand)?.extends;
  // Onde a edição grava: só no tema ativo (override) ou na origem do token (afeta todos os temas que a usam)
  const [target, setTarget] = useState(parent ? 'override' : 'source');
  useEffect(() => { setTarget(parent ? 'override' : 'source'); }, [brand]); // eslint-disable-line
  const [layer, setLayer] = useState('semantic');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [allFiles, setAllFiles] = useState({ layers: {} });
  useEffect(() => { api('/api/tokens').then(setAllFiles); }, []);

  // Problemas de validação (nome, $type, alias, contraste…) do tema ativo, por token.
  // A rota tokens/error ou tokens/warning já abre filtrada (link da Visão geral).
  const [issues, setIssues] = useState([]);
  const [issueFilter, setIssueFilter] = useState(ISSUE_FILTERS.includes(params[0]) ? params[0] : 'all');
  const issueThumb = useTabThumb(issueFilter);
  useEffect(() => { if (ISSUE_FILTERS.includes(params[0])) setIssueFilter(params[0]); }, [params[0]]); // eslint-disable-line
  useEffect(() => { api('/api/validate').then(setIssues).catch(() => setIssues([])); }, [version]);
  // Problema de outro modo ou de outra marca não é deste tema:
  //  - arquivos de outro modo (semânticos ou ajustes do tema);
  //  - arquivos de marcas fora da cadeia do tema ativo (raiz → … → tema);
  //  - avisos de tema (theme-*) de outro tema.
  const otherModeFile = useMemo(() => {
    const L = config?.layers ?? {};
    const others = (config?.themes?.modes ?? []).filter((m) => m !== mode);
    const brands = (config?.themes?.brands ?? []).map((b) => (typeof b === 'string' ? { id: b } : b));
    const chain = new Set();
    for (let id = brand, n = 0; id && n < 50 && !chain.has(id); n++) { chain.add(id); id = brands.find((b) => b.id === id)?.extends; }
    const brandRe = (tpl) => tpl && new RegExp('^' + tpl.replace(/\./g, '\\.').replace('{brand}', '([^/.]+)').replace('{mode}', '[^/.]+') + '$');
    const reBrand = brandRe(L.brand), reBrandMode = brandRe(L.brandMode ?? 'tokens/brands/{brand}.{mode}.json');
    return (file, i) => {
      if (i?.rule?.startsWith('theme-') && i.params?.id && i.params.id !== brand) return true;
      if (!file) return false;
      if (others.some((m) => file === L.semantic?.replace('{mode}', m) || file.endsWith(`.${m}.json`))) return true;
      const hit = file.match(reBrandMode ?? /$^/) ?? file.match(reBrand ?? /$^/);
      return Boolean(hit && !chain.has(hit[1]));
    };
  }, [config, mode, brand]);
  const byName = useMemo(() => {
    const here = `${brand}/${mode}`;
    const m = new Map();
    for (const i of issues) {
      if (!i.name || otherModeFile(i.file, i)) continue;
      const th = themeOfIssue(i);
      if (th && th !== here) continue;
      if (!m.has(i.name)) m.set(i.name, []);
      m.get(i.name).push(i);
    }
    for (const list of m.values()) list.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
    return m;
  }, [issues, brand, mode, otherModeFile]);
  const levelOf = (t) => { const l = byName.get(t.name); return !l ? null : l.some((i) => i.level === 'error') ? 'error' : 'warning'; };
  const hasLevel = (t, lv) => (byName.get(t.name) ?? []).some((i) => i.level === lv);
  const issueCount = useMemo(() => ({ error: theme.filter((t) => hasLevel(t, 'error')).length, warning: theme.filter((t) => hasLevel(t, 'warning')).length }), [theme, byName]); // eslint-disable-line
  const matches = (t) => (issueFilter === 'all' || hasLevel(t, issueFilter)) && (!q || t.name.includes(q.toLowerCase()) || String(t.value).toLowerCase().includes(q.toLowerCase()));
  const counts = useMemo(() => Object.fromEntries(LAYERS.map((l) => [l.value, theme.filter((t) => t.layer === l.value && matches(t)).length])), [theme, issueFilter, q, byName]); // eslint-disable-line
  // Com filtro de problema, a camada aberta sem nenhum pula para a primeira que tem.
  useEffect(() => {
    if (issueFilter === 'all' || counts[layer] > 0) return;
    const first = LAYERS.find((l) => counts[l.value] > 0);
    if (first) setLayer(first.value);
  }, [issueFilter, counts]); // eslint-disable-line
  const rows = theme.filter((t) => t.layer === layer && matches(t));
  // agrupa pelo papel (prefixo do nome), não pelo arquivo: num tema derivado o mesmo grupo mistura herdados e overrides
  const groups = rows.reduce((acc, t) => { const g = t.name.split('.').slice(0, 2).join('.'); (acc[g] ??= []).push(t); return acc; }, {});
  const suggestions = theme.filter((t) => ({ semantic: ['primitives', 'brand'], foundation: ['primitives', 'brand'], brand: ['primitives'], components: ['semantic', 'foundation'], primitives: [] }[layer] ?? []).includes(t.layer)).map((t) => `{${t.name}}`);

  const save = async (t, value) => {
    try {
      if (target === 'override') {
        await api(`/api/themes/${brand}/override`, { method: 'PUT', body: { mode, name: t.name, value } });
        toast(tr('toast.themeOverride'), `${brand}${t.layer === 'semantic' ? ` · ${mode}` : ''}: ${t.name} → ${value}`, 'success');
      } else {
        await api('/api/tokens/value', { method: 'PUT', body: { file: t.file, name: t.name, value } });
        toast(tr('toast.tokenUpdated'), `${t.name} → ${value} (${t.file})`, 'success');
      }
      bump();
    } catch (e) { toast(tr('fail.token'), errText(e), 'error'); }
  };
  const revert = async (t) => {
    try { await api(`/api/themes/${brand}/override`, { method: 'DELETE', body: { mode, name: t.name } }); toast(tr('toast.themeReverted'), t.name, 'success'); bump(); }
    catch (e) { toast(tr('fail.generic'), errText(e), 'error'); }
  };
  // primitivos são compartilhados: não se sobrescrevem por tema
  const editable = (t) => target === 'source' || t.layer !== 'primitives';
  const canRevert = (t) => t.origin?.kind === 'own' && (parent || t.layer === 'semantic');
  const originBadge = (t) => {
    if (t.origin?.kind === 'own') return parent || t.layer === 'semantic' ? <Badge tone="info">{tr('tk.origin.override')}</Badge> : <Badge tone="secondary">{tr('tk.origin.brand')}</Badge>;
    if (t.origin?.kind === 'inherited') return <Badge icon={GitFork}>{tr('tk.origin.inherited', { from: t.origin.from })}</Badge>;
    return <span className="small muted">{tr('tk.origin.base')}</span>;
  };

  const remove = async () => {
    await api('/api/tokens/value', { method: 'DELETE', body: { file: removing.file, name: removing.name } });
    toast(tr('toast.tokenRemoved'), removing.name, 'success'); setRemoving(null); bump();
  };
  const info = LAYERS.find((l) => l.value === layer);

  return (
    <div className="page">
      <div className="page-header">
        <div><h1>{tr('nav.tokens')}</h1><p>{tr('tk.lead')}</p></div>
        <div className="row" style={{ gap: 12 }}><ActiveThemeChip /><Button icon={Plus} onClick={() => setAdding(true)}>{tr('tk.new')}</Button></div>
      </div>
      <div className="row between">
        <Tabs value={layer} onChange={setLayer} items={LAYERS.map((l) => ({ value: l.value, label: tr(l.label), count: counts[l.value] }))} />
        <div className="row tk-tools">
          <div className="tabs issue-filter" role="radiogroup" aria-label={tr('tk.filter.label')} ref={issueThumb}>
            {ISSUE_FILTERS.map((f) => {
              const Icon = f === 'error' ? AlertCircle : f === 'warning' ? AlertTriangle : null;
              return (
                <button key={f} type="button" role="radio" aria-checked={issueFilter === f} aria-selected={issueFilter === f} className={`tab ${f}`} onClick={() => setIssueFilter(f)}
                  title={f === 'all' ? undefined : tr(`tk.filter.${f}.title`, { n: issueCount[f] })}>
                  {Icon && <Icon size={14} aria-hidden />}{tr(`tk.filter.${f}`)}{f !== 'all' && <span className="count">{issueCount[f]}</span>}
                </button>
              );
            })}
          </div>
          <div className="search tk-search"><Search /><input className="input" placeholder={tr('tk.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tr('tk.search.label')} /></div>
        </div>
      </div>
      <p className="muted small">{tr(info.hint)}</p>
      <div className="edit-target">
        <div className="stack" style={{ gap: 2 }}>
          <strong className="small">{tr('tk.target')}</strong>
          <span className="small muted"><Rich text={target === 'override'
            ? tr(parent ? 'tk.target.override.parent' : 'tk.target.override', { theme: layer === 'semantic' ? `${brand} · ${mode}` : brand, parent })
            : tr('tk.target.source')} /></span>
        </div>
        <Tabs value={target} onChange={setTarget} items={[{ value: 'override', label: tr('tk.target.only', { brand }) }, { value: 'source', label: tr('tk.target.atSource') }]} />
      </div>
      <datalist id="token-suggestions">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>

      {Object.entries(groups).map(([g, list]) => (
        <Card key={g} title={<span className="token-name" style={{ fontSize: 13 }}>{g}</span>} flush>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th style={{ width: '28%' }}>{tr('tk.col.token')}</th><th>{tr('tk.col.value')}</th><th>{tr('tk.col.resolved')}</th><th>{tr('tk.col.origin')}</th><th>{tr('tk.col.type')}</th><th style={{ width: 96 }} /></tr></thead>
              <tbody>{list.map((t) => (
                <tr key={t.name} className={levelOf(t) ? `has-issue ${levelOf(t)}` : undefined}>
                  <td><div className="token-name">{t.name}</div><div className="chain">{t.cssVar}</div>{byName.get(t.name) && <IssueList issues={byName.get(t.name)} />}</td>
                  <td><ValueEditor token={t} disabled={!editable(t)} onSave={(v) => save(t, v)} />{!editable(t) && <div className="chain">{tr('tk.primitiveAtSource')}</div>}</td>
                  <td>
                    {t.error ? <Badge tone="danger" icon={AlertCircle}>{tokenError(t)}</Badge> : (
                      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>{isColor(t.resolved) && <Swatch value={t.resolved} />}<code>{String(t.resolved)}</code>
                        {t.chain?.length > 0 && <span className="chain" title={t.chain.join(' → ')}><Link2 size={11} /> {t.chain.length}</span>}</div>
                    )}
                  </td>
                  <td>{originBadge(t)}{target === 'source' && <div className="chain">{t.file.replace('tokens/', '')}</div>}</td>
                  <td><Badge tone="secondary">{t.type}</Badge></td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {canRevert(t) && <Button variant="ghost" size="sm" icon={Undo2} aria-label={tr('tk.revert.label', { name: t.name })} title={tr('tk.revert')} onClick={() => revert(t)} />}
                    {target === 'source' && <Button variant="ghost" size="sm" icon={Trash2} aria-label={tr('tk.remove.label', { name: t.name })} onClick={() => setRemoving(t)} />}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      ))}
      {!rows.length && (issueFilter !== 'all' && !issueCount[issueFilter]
        ? <Alert tone="success" title={tr(issueFilter === 'error' ? 'tk.filter.noErrors' : 'tk.filter.noWarnings')} />
        : <Alert tone="info" title={tr(issueFilter === 'all' ? 'tk.empty' : 'tk.filter.empty')} />)}

      <AddTokenDialog open={adding} onClose={() => setAdding(false)} files={allFiles} layer={layer} onDone={() => { setAdding(false); bump(); api('/api/tokens').then(setAllFiles); }} toast={toast} tr={tr} errText={errText} />
      <Dialog open={Boolean(removing)} onClose={() => setRemoving(null)} title={tr('tk.remove.title')} footer={<><Button variant="outline" onClick={() => setRemoving(null)}>{tr('ui.cancel')}</Button><Button variant="destructive" onClick={remove}>{tr('ui.remove')}</Button></>}>
        <p className="muted"><Rich text={tr('tk.remove.d', { name: removing?.name, file: removing?.file })} /></p>
      </Dialog>
    </div>
  );
}

function AddTokenDialog({ open, onClose, files, layer, onDone, toast, tr, errText }) {
  const fileOptions = Object.entries(files.layers ?? {}).filter(([, l]) => l === layer).map(([f]) => f);
  const [form, setForm] = useState({ file: '', name: '', type: 'color', value: '' });
  useEffect(() => { if (open) setForm({ file: fileOptions[0] ?? '', name: '', type: layer === 'primitives' ? 'color' : 'color', value: '' }); }, [open, layer]); // eslint-disable-line
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const valid = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/.test(form.name) && form.value && form.file;
  const submit = async () => {
    try { await api('/api/tokens/value', { method: 'PUT', body: { ...form } }); toast(tr('toast.tokenCreated'), form.name, 'success'); onDone(); }
    catch (e) { toast(tr('fail.token'), errText(e), 'error'); }
  };
  return (
    <Dialog open={open} onClose={onClose} title={tr('tk.new')} footer={<><Button variant="outline" onClick={onClose}>{tr('ui.cancel')}</Button><Button disabled={!valid} onClick={submit}>{tr('ui.create')}</Button></>}>
      <Field label={tr('tk.new.file')} id="nt-file"><Select id="nt-file" value={form.file} onChange={set('file')} options={fileOptions.length ? fileOptions : ['']} /></Field>
      <Field label={tr('tk.new.name')} id="nt-name" hint={tr('tk.new.name.hint')}><input id="nt-name" className="input mono" value={form.name} onChange={(e) => set('name')(e.target.value)} /></Field>
      <div className="grid grid-2">
        <Field label={tr('tk.col.type')} id="nt-type"><Select id="nt-type" value={form.type} onChange={set('type')} options={TYPES} /></Field>
        <Field label={tr('tk.col.value')} id="nt-value" hint={tr('tk.new.value.hint')}><input id="nt-value" className="input mono" list="token-suggestions" value={form.value} onChange={(e) => set('value')(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
