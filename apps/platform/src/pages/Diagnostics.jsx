import { useEffect, useMemo, useState } from 'react';
import { ScanSearch, Loader2, FileWarning, FolderSearch, Lightbulb, History } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Button, Badge, Alert, Empty, Field, Select, Tabs, Swatch, Rich, PageSkeleton } from '../ui/index.jsx';
import { FolderField } from '../ui/folder-picker.jsx';
import { GridBaseCard, LayoutGridCard, useGrid } from './DiagnosticsGrid.jsx';

const CODES = ['hardcoded', 'offGrid', 'nearColors', 'redefinedVar', 'sameValueVars', 'unusedVar'];

/** Tag padrão de toda sugestão do DS Studio (decisão de 16/12/2026). */
export function SuggestionTag() {
  const { t } = useStudio();
  return <Badge tone="info" icon={Lightbulb}>{t('diag.suggestion')}</Badge>;
}

function Where({ f }) {
  const { t } = useStudio();
  const locs = f.locations ?? [];
  return (
    <div className="stack" style={{ gap: 2 }}>
      {locs.slice(0, 3).map((l, i) => <code key={i} className="small">{l.file}{l.line ? `:${l.line}` : ''}</code>)}
      {locs.length > 3 && <span className="small muted">{t('diag.more', { n: locs.length - 3 })}</span>}
    </div>
  );
}

export default function Diagnostics() {
  const { t, toast, errText, ago, version, bump } = useStudio();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ path: '' });
  const [grid, setGrid] = useGrid(version);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState(null);
  const [selected, setSelected] = useState('');
  const [tab, setTab] = useState('hardcoded');

  const [loadError, setLoadError] = useState(null);
  // Só entra na lista o que é relatório (tem resumo). Outros .json na pasta diagnostics/ — ex.: uma exportação crua
  // do Figma guardada ali — não são relatórios e antes derrubavam a página.
  const load = () => api('/api/diagnostics').then((raw) => {
    const d = { ...raw, reports: (raw.reports ?? []).filter((r) => r.summary && r.ranAt) };
    setLoadError(null);
    setData(d);
    setForm((f) => ({ path: f.path || d.settings.codePath }));
    if (!selected && d.reports[0]) setSelected(d.reports[0].id);
  }).catch((e) => setLoadError(e));
  useEffect(() => { load(); }, [version]); // eslint-disable-line
  const [badReport, setBadReport] = useState(false);
  useEffect(() => {
    if (!selected) return;
    api(`/api/diagnostics/${selected}`).then((r) => {
      const ok = Array.isArray(r?.findings) && r.summary && r.coverage && r.structure;
      setBadReport(!ok);
      setReport(ok ? r : null);
    }).catch(() => { setBadReport(false); setReport(null); });
  }, [selected]);

  const run = async () => {
    setRunning(true);
    try {
      const r = await api('/api/diagnostics/code', { method: 'POST', body: form });
      setReport(r); setSelected(r.id);
      toast(t('diag.done'), t('diag.done.d', { n: r.findings.length, read: r.coverage.read, files: r.coverage.files }), 'success');
      bump();
    } catch (e) { toast(t('fail.diagnostic'), errText(e), 'error'); }
    finally { setRunning(false); }
  };

  const counts = useMemo(() => Object.fromEntries(CODES.map((c) => [c, report?.findings.filter((f) => f.code === c).length ?? 0])), [report]);
  useEffect(() => { if (report && !counts[tab]) setTab(CODES.find((c) => counts[c]) ?? 'hardcoded'); }, [report]); // eslint-disable-line
  // Nunca em branco: erro ao carregar → aviso; carregando → skeleton
  if (loadError && !data) return <div className="page"><Alert tone="danger" title={t('diag.loadFail')}>{errText(loadError)}</Alert></div>;
  if (!data) return <PageSkeleton />;
  const rows = report?.findings.filter((f) => f.code === tab) ?? [];
  const cov = report?.coverage;
  const occurrences = report?.findings.filter((f) => f.code === 'hardcoded').reduce((n, f) => n + f.count, 0) ?? 0;

  return (
    <div className="page">
      <div className="page-header">
        <div><h1>{t('nav.diagnostics')}</h1><p><Rich text={t('diag.lead')} /></p></div>
      </div>

      <div className="grid grid-2">
        <Card title={t('diag.code')} description={t('diag.code.d')}
          footer={<Button icon={running ? Loader2 : ScanSearch} className={running ? 'is-loading' : ''} disabled={running || !form.path.trim()} onClick={run}>{t(running ? 'diag.running' : 'diag.run')}</Button>}>
          <div className="stack" style={{ gap: 16 }}>
            <Field label={t('diag.path')} id="dg-path" hint={t('diag.path.hint')}>
              <FolderField id="dg-path" placeholder={t('diag.path.placeholder')} value={form.path} onChange={(v) => setForm((f) => ({ ...f, path: v }))} onEnter={run} disabled={running} />
            </Field>
            {/* a base agora é identificada/aplicada no cartão "Base do grid" abaixo; aqui só mostra qual vale */}
            <div className="field">
              <span className="label">{t('diag.grid')}</span>
              <span className="small">
                <Rich text={data.settings.gridBase ? t(`diag.grid.now.${data.settings.gridSource}`, { base: data.settings.gridBase }) : t('diag.grid.now.none')} />
                {' · '}<a href="#grid-base" className="link" onClick={(e) => { e.preventDefault(); document.getElementById('grid-base')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>{t('diag.grid.adjust')}</a>
              </span>
            </div>
          </div>
        </Card>
        <Card title={t('diag.figma')} description={t('diag.figma.d')}>
          <Empty icon={FolderSearch} title={t('diag.figma.soon')}>{t('diag.figma.soon.d')}</Empty>
        </Card>
      </div>

      <GridBaseCard grid={grid} setGrid={setGrid} onChanged={load} />
      <LayoutGridCard grid={grid} setGrid={setGrid} />

      {data.reports.length > 0 && (
        <div className="row between">
          <span className="row small muted" style={{ gap: 6 }}><History size={14} />{t('diag.history', { n: data.reports.length })}</span>
          <Select className="input-sm" value={selected} onChange={setSelected} aria-label={t('diag.history.label')}
            options={data.reports.map((r) => ({ value: r.id, label: `${r.source?.name ?? r.kind} · ${new Date(r.ranAt).toLocaleString()}${r.ranBy?.name ? ` · ${r.ranBy.name}` : ''}` }))} />
        </div>
      )}

      {badReport && <Alert tone="warning" title={t('diag.badReport')}>{t('diag.badReport.d', { id: selected })}</Alert>}
      {!report ? (
        <Card><Empty icon={ScanSearch} title={t('diag.empty')}>{t('diag.empty.d')}</Empty></Card>
      ) : (
        <>
          <p className="small muted"><Rich text={t('diag.reportMeta', { name: report.source?.name, path: report.source?.path, ago: ago(report.ranAt), who: report.ranBy?.name || t('diag.unknownAuthor'), base: report.options.gridBase ? `${report.options.gridBase}px` : t('diag.grid.noneShort') })} /></p>

          <div className="grid grid-3">
            <Card><div className="stat"><div className="label">{t('diag.stat.read')}</div><div className="value">{report.summary.readPct == null ? '—' : `${report.summary.readPct}%`}</div><div className="hint">{t('diag.stat.read.d', { read: cov.read, files: cov.files })}{cov.embedded ? ` · ${t('diag.stat.embedded', { n: cov.embedded })}` : ''}</div></div></Card>
            <Card><div className="stat"><div className="label">{t('diag.stat.tokenized')}</div><div className="value">{report.summary.tokenizedPct ?? '—'}{report.summary.tokenizedPct != null ? '%' : ''}</div><div className="hint">{t('diag.stat.tokenized.d', { tokenized: cov.tokenized, hardcoded: cov.hardcoded })}</div></div></Card>
            <Card><div className="stat"><div className="label">{t('diag.stat.suggestions')}</div><div className="value">{report.summary.suggestions}</div><div className="hint">{t('diag.stat.suggestions.d', { n: report.findings.length, occ: occurrences })}</div></div></Card>
          </div>

          {cov.files === 0 && <Alert tone="warning" title={t('diag.coverage.none')}><Rich text={t('diag.coverage.none.d')} /></Alert>}

          {(cov.unread.length > 0 || cov.computed > 0 || cov.truncated) && (
            <Alert tone="warning" title={t('diag.coverage.title', { n: cov.unread.length, computed: cov.computed })}>
              <p className="small" style={{ margin: '4px 0 8px' }}>{t('diag.coverage.d')}</p>
              {cov.truncated && <div className="small">{t('diag.coverage.truncated', { n: cov.truncated })}</div>}
              <div className="stack" style={{ gap: 2 }}>
                {cov.unread.slice(0, 12).map((u) => <span key={u.file} className="small row" style={{ gap: 6 }}><FileWarning size={13} /><code>{u.file}</code> — {t(`diag.unread.${u.code}`, u.params ?? {})}</span>)}
                {cov.unread.length > 12 && <span className="small muted">{t('diag.more', { n: cov.unread.length - 12 })}</span>}
              </div>
            </Alert>
          )}

          <Card title={t('diag.structure')} description={t('diag.structure.d')}>
            <div className="stack" style={{ gap: 12 }}>
              <div className="row small" style={{ gap: 16 }}>
                <span>{t('diag.structure.scss', { n: report.structure.scssVars })}</span>
                <span>{t('diag.structure.css', { n: report.structure.cssVars })}</span>
                <span>{t('diag.structure.maps', { n: report.structure.maps })}</span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {Object.entries(report.structure.layers).filter(([, n]) => n).map(([l, n]) => <Badge key={l} tone={l === 'unknown' ? 'warning' : 'secondary'}>{t(`layer.${l === 'unknown' ? 'other' : l}`)} · {n}</Badge>)}
              </div>
              {report.structure.prefixes.length > 0 && <div className="small muted">{t('diag.structure.prefixes')} {report.structure.prefixes.map((p) => `${p.prefix} (${p.n})`).join(' · ')}</div>}
            </div>
          </Card>

          <Card title={t('diag.findings')} description={t('diag.findings.d')} flush
            action={<Tabs value={tab} onChange={setTab} items={CODES.map((c) => ({ value: c, label: t(`diag.tab.${c}`), count: counts[c] }))} />}>
            {rows.length ? (
              <div className="table-wrap" style={{ maxHeight: 560 }}>
                <table className="table">
                  <thead><tr><th>{t('diag.col.finding')}</th><th style={{ width: 90 }}>{t('diag.col.count')}</th><th>{t('diag.col.where')}</th><th>{t('diag.col.suggestion')}</th></tr></thead>
                  <tbody>{rows.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                          {f.code === 'hardcoded' && f.category === 'color' && <Swatch value={f.params.value} />}
                          <span><Rich text={t(`diag.f.${f.code}`, { ...f.params, category: t(`diag.cat.${f.category}`) })} /></span>
                        </div>
                        {f.items && f.code === 'nearColors' && <div className="row" style={{ gap: 6, marginTop: 6 }}>{f.items.map((i) => <span key={i.hex} className="row small" style={{ gap: 4 }}><Swatch value={i.hex} /><code>{i.hex}</code>{i.de > 0 && <span className="muted">ΔE {i.de}</span>}</span>)}</div>}
                        {f.items && f.code === 'redefinedVar' && <div className="stack small muted" style={{ gap: 2, marginTop: 4 }}>{f.items.map((i, k) => <span key={k}><code>{i.value}</code> — {i.file}:{i.line}</span>)}</div>}
                      </td>
                      <td>{f.count}</td>
                      <td><Where f={f} /></td>
                      <td>{f.suggestion ? <div className="stack" style={{ gap: 4, justifyItems: 'start' }}><SuggestionTag /><span className="small"><Rich text={t(`diag.s.${f.suggestion.code}`, f.suggestion.params)} /></span></div> : <span className="small muted">—</span>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <div style={{ padding: 24 }}><Empty icon={ScanSearch} title={t('diag.none')} /></div>}
          </Card>
          <p className="small muted">{t('diag.nextReview')}</p>
        </>
      )}
    </div>
  );
}
