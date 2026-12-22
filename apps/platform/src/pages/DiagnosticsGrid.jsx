// Diagnóstico › Grids: a base do espaçamento (identificada nos tokens e no Figma) e o grid de layout (colunas por breakpoint).
// A base só entra no dsp.config.json quando alguém aplica; sem base, o diagnóstico não aponta espaçamento fora do grid.
import { useEffect, useMemo, useState } from 'react';
import { Ruler, LayoutGrid, Check, RotateCcw, Save, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Button, Badge, Tabs, Skeleton, SkeletonGate, Rich, useTabThumb } from '../ui/index.jsx';
import { SuggestionTag } from './Diagnostics.jsx';

const px = (n) => `${Math.round(n * 100) / 100}px`;

export function useGrid(version) {
  const [grid, setGrid] = useState(undefined);
  useEffect(() => { api('/api/grid').then(setGrid).catch(() => setGrid(null)); }, [version]);
  return [grid, setGrid];
}

/* ---------- Base do grid ---------- */
export function GridBaseCard({ grid, setGrid, onChanged }) {
  const { t, toast, errText, ago } = useStudio();
  const [busy, setBusy] = useState(false);
  const b = grid?.base;
  const all = b?.all;
  // bases que valem a pena oferecer: ≥ 4, cobrindo algo; sem valores, oferece as comuns (4 e 8)
  const options = useMemo(() => {
    if (!all) return [];
    if (!all.total) return [4, 8].map((base) => ({ base, pct: null, off: [] }));
    return all.candidates.filter((c) => c.base >= 4 && c.match > 0).sort((x, y) => y.pct - x.pct || y.base - x.base).slice(0, 5);
  }, [all]);
  const [pick, setPick] = useState(null);
  const chosen = pick ?? all?.suggestion ?? options[0]?.base ?? 4;
  const chosenInfo = all?.candidates.find((c) => c.base === chosen);
  const candThumb = useTabThumb(chosen);

  if (grid === undefined) return <GridSkeleton title={t('grid.base')} />;
  if (!grid) return null;
  const eff = b.effective;
  const shownBase = eff.base ?? chosen; // base usada para pintar o que fica fora
  const offSet = new Set(all.candidates.find((c) => c.base === shownBase)?.off ?? []);

  const apply = async (base) => {
    setBusy(true);
    try {
      const next = await api('/api/grid/base', { method: 'PUT', body: { base } });
      setGrid(next); setPick(null); onChanged?.();
      toast(base == null ? t('grid.base.cleared') : t('grid.base.applied', { base }), base == null ? t('grid.base.cleared.d') : t('grid.base.applied.d'), 'success');
    } catch (e) { toast(t('grid.base.fail'), errText(e), 'error'); }
    finally { setBusy(false); }
  };

  const sourceLine = (key, a) => {
    if (!a) return t('grid.src.figma.none');
    if (!a.total) return t(`grid.src.${key}.empty`);
    return t(`grid.src.${key}`, { n: a.total, pattern: a.detected ? `${a.detected}px` : t('grid.src.noPattern'), when: key === 'figma' && b.figmaAt ? ago(b.figmaAt) : '' });
  };

  return (
    <Card title={<span className="row" style={{ gap: 8 }}><Ruler size={16} aria-hidden />{t('grid.base')}</span>} description={t('grid.base.d')}>
      <div className="stack" style={{ gap: 16 }} id="grid-base">
        {eff.source === 'applied' && (
          <div className="grid-status">
            <div className="row" style={{ gap: 8 }}><Badge tone="success" icon={Check}>{t('grid.base.isApplied', { base: eff.base })}</Badge></div>
            <p className="small muted"><Rich text={all.total ? (all.detected === eff.base ? t('grid.base.applied.match', { n: all.total }) : all.detected ? t('grid.base.applied.other', { detected: all.detected }) : t('grid.base.applied.noPattern', { n: offSet.size })) : t('grid.base.applied.noValues')} /></p>
            <div><Button variant="outline" size="sm" icon={RotateCcw} disabled={busy} onClick={() => apply(null)}>{t('grid.base.clear')}</Button></div>
          </div>
        )}
        {eff.source === 'detected' && (
          <div className="grid-status">
            <div className="row" style={{ gap: 8 }}><Badge tone="success" icon={Check}>{t('grid.base.isDetected', { base: eff.base })}</Badge></div>
            <p className="small muted"><Rich text={t('grid.base.detected.d', { n: all.total, base: eff.base })} /></p>
          </div>
        )}
        {eff.source === 'none' && (
          <div className="grid-status none">
            <div className="row" style={{ gap: 8 }}><AlertTriangle size={16} aria-hidden className="tone-warning" /><strong>{t(all.total ? 'grid.base.none' : 'grid.base.noValues')}</strong></div>
            <p className="small muted"><Rich text={all.total ? t('grid.base.none.d', { match: chosenInfo?.match ?? 0, total: all.total, base: chosen }) : t('grid.base.noValues.d')} /></p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <SuggestionTag />
              <div className="tabs grid-candidates" role="radiogroup" aria-label={t('grid.base.candidates')} ref={candThumb}>
                {options.map((o) => (
                  <button key={o.base} type="button" role="radio" className="tab" aria-checked={chosen === o.base} aria-selected={chosen === o.base} onClick={() => setPick(o.base)}>
                    {o.base}px{o.pct != null && <span className="count">{o.pct}%</span>}
                  </button>
                ))}
              </div>
            </div>
            <p className="small"><Rich text={all.total ? t('grid.base.apply.d', { base: chosen, n: chosenInfo?.off.length ?? 0 }) : t('grid.base.apply.d.noValues', { base: chosen })} /></p>
            <div><Button size="sm" disabled={busy} onClick={() => apply(chosen)}>{t('grid.base.apply', { base: chosen })}</Button></div>
          </div>
        )}

        {all.total > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <span className="small muted">{t('grid.values', { base: shownBase })}</span>
            <div className="grid-values">
              {all.values.map((v) => (
                <span key={v} className={`grid-value ${offSet.has(v) ? 'off' : ''}`} title={offSet.has(v) ? t('grid.value.off', { v: px(v), base: shownBase }) : t('grid.value.on', { v: px(v), base: shownBase })}>
                  {px(v)}
                </span>
              ))}
            </div>
            {offSet.size > 0 && <span className="small muted">{t('grid.values.legend', { n: offSet.size })}</span>}
          </div>
        )}

        <div className="grid-sources small muted">
          <span>{sourceLine('repo', b.repo)}</span>
          <span>{sourceLine('figma', b.figma)}</span>
          {b.agree === false && <span className="tone-warning">{t('grid.src.disagree')}</span>}
        </div>
      </div>
    </Card>
  );
}

/* ---------- Grid de layout ---------- */
const same = (a, b) => JSON.stringify(a?.breakpoints) === JSON.stringify(b?.breakpoints);

// Exemplo de página por cima das colunas, responsivo como nos docs do Bootstrap (col-12 → col-md-8/col-md-4 → col-lg-4):
// em tela estreita tudo empilha; a partir de 768px conteúdo + lateral; cartões 1 → 2 (576px) → 3 (992px) por linha.
function exampleRows(n, w) {
  const part = (f) => Math.max(1, Math.round(n * f));
  const rows = [[n]]; // cabeçalho
  if (w >= 768 && part(2 / 3) < n) rows.push([part(2 / 3), n - part(2 / 3)]); else rows.push([n], [n]); // conteúdo + lateral
  const perRow = w >= 992 && n % 3 === 0 ? 3 : w >= 576 && n % 2 === 0 ? 2 : 1;
  for (let left = 3; left > 0; left -= perRow) rows.push(Array.from({ length: Math.min(perRow, left) }, () => n / perRow)); // 3 cartões
  return rows;
}

const screenOf = (bp) => (bp.min > 0 ? bp.min : 375); // xs/base: um celular comum

// Breakpoint em que a prévia abre: o maior que começa em até 1200px (lg do DS, xl do Bootstrap).
// Se todos começam acima disso, o primeiro.
const DEFAULT_BP_MIN = 1200;
function defaultBpIndex(layout) {
  const bps = layout?.breakpoints || [];
  let best = -1;
  bps.forEach((b, i) => { if (b.min <= DEFAULT_BP_MIN && (best < 0 || b.min >= bps[best].min)) best = i; });
  return best < 0 ? 0 : best;
}

// refW = a maior tela entre os breakpoints: a prévia mantém a proporção (o xs aparece estreito, o xxl ocupa tudo)
function LayoutPreview({ bp, refW }) {
  const { t } = useStudio();
  const W = screenOf(bp);
  const C = bp.container ? Math.min(bp.container, W) : W;
  const content = C - 2 * bp.margin;
  const col = (content - bp.gutter * (bp.columns - 1)) / bp.columns;
  if (!(col > 0)) return <p className="small tone-danger">{t('layout.noFit', { w: W })}</p>;
  const pct = (v) => `${(v / W) * 100}%`;
  const side = (W - C) / 2;
  const colLeft = (i) => side + bp.margin + i * (col + bp.gutter);
  const spanWidth = (span) => span * col + (span - 1) * bp.gutter;
  return (
    <figure className="layout-preview" aria-label={t('layout.preview.label', { w: W, n: bp.columns })}>
      <figcaption className="small muted"><Rich text={t('layout.measure', { n: bp.columns, col: px(col), gutter: bp.gutter, margin: bp.margin, c: px(C), w: W })} /></figcaption>
      <div className="layout-stage"><div className="layout-viewport" style={{ width: `${Math.min(100, (W / refW) * 100)}%`, '--rows': exampleRows(bp.columns, W).length }}>
        {side > 0 && <><i className="layout-outside" style={{ left: 0, width: pct(side) }} /><i className="layout-outside" style={{ right: 0, width: pct(side) }} /></>}
        <i className="layout-margin" style={{ left: pct(side), width: pct(bp.margin) }} />
        <i className="layout-margin" style={{ left: pct(side + C - bp.margin), width: pct(bp.margin) }} />
        {Array.from({ length: bp.columns }, (_, i) => <i key={i} className="layout-col" style={{ left: pct(colLeft(i)), width: pct(col) }} />)}
        <div className="layout-example">
          {exampleRows(bp.columns, W).map((row, r) => {
            let start = 0;
            return (
              <div key={r} className="layout-row">
                {row.map((span, k) => {
                  const el = <span key={k} className="layout-block" style={{ left: pct(colLeft(start)), width: pct(spanWidth(span)) }}>{span}</span>;
                  start += span;
                  return el;
                })}
              </div>
            );
          })}
        </div>
      </div></div>
      <div className="layout-legend small muted">
        <span><i className="sw col" />{t('layout.legend.col')}</span>
        <span><i className="sw margin" />{t('layout.legend.margin')}</span>
        {side > 0 && <span><i className="sw outside" />{t('layout.legend.outside')}</span>}
        <span><i className="sw block" />{t('layout.legend.example')}</span>
      </div>
    </figure>
  );
}

export function LayoutGridCard({ grid, setGrid }) {
  const { t, toast, errText } = useStudio();
  const lay = grid?.layout;
  const sources = useMemo(() => {
    if (!lay) return [];
    return [
      lay.saved && { value: 'saved', label: t('layout.src.saved'), layout: lay.saved },
      lay.presets.ds && { value: 'ds', label: t('layout.src.ds'), layout: lay.presets.ds },
      { value: 'bootstrap', label: 'Bootstrap 5', layout: lay.presets.bootstrap },
    ].filter(Boolean);
  }, [lay, t]);
  const [src, setSrc] = useState(null);
  const [draft, setDraft] = useState(null);
  const [bpIdx, setBpIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { // início: o salvo; senão a sugestão (breakpoints do DS, senão Bootstrap)
    if (!sources.length || draft) return;
    setSrc(sources[0].value); setDraft(structuredClone(sources[0].layout)); setBpIdx(defaultBpIndex(sources[0].layout));
  }, [sources]); // eslint-disable-line
  const bpThumb = useTabThumb(bpIdx);

  if (grid === undefined) return <GridSkeleton title={t('layout.title')} tall />;
  if (!grid || !draft) return null;
  const bp = draft.breakpoints[Math.min(bpIdx, draft.breakpoints.length - 1)];
  const dirty = !same(draft, lay.saved);
  const isSuggestion = !lay.saved || src !== 'saved';

  const choose = (v) => { const s = sources.find((x) => x.value === v); setSrc(v); setDraft(structuredClone(s.layout)); setBpIdx(defaultBpIndex(s.layout)); };
  const edit = (key, raw) => {
    const n = raw === '' ? (key === 'container' ? null : NaN) : Number(raw);
    setDraft((d) => ({ ...d, preset: 'custom', breakpoints: d.breakpoints.map((b, i) => (i === bpIdx ? { ...b, [key]: n } : b)) }));
    setSrc('custom');
  };
  const save = async (layout) => {
    setBusy(true);
    try {
      const next = await api('/api/grid/layout', { method: 'PUT', body: { layout } });
      setGrid(next);
      if (layout) { setSrc('saved'); setDraft(structuredClone(next.layout.saved)); } else { setDraft(null); }
      toast(t(layout ? 'layout.saved' : 'layout.removed'), t('layout.saved.d'), 'success');
    } catch (e) { toast(t('layout.fail'), errText(e), 'error'); }
    finally { setBusy(false); }
  };
  const field = (key, label, opts = {}) => (
    <label className="field layout-field">
      <span className="label small">{label}</span>
      <input className="input input-sm mono" type="number" inputMode="numeric" min={opts.min ?? 0} max={opts.max} step={1}
        value={bp[key] == null || Number.isNaN(bp[key]) ? '' : bp[key]} placeholder={opts.placeholder} onChange={(e) => edit(key, e.target.value)} />
    </label>
  );

  return (
    <Card title={<span className="row" style={{ gap: 8 }}><LayoutGrid size={16} aria-hidden />{t('layout.title')}</span>} description={t('layout.d')}
      footer={<>
        <Button size="sm" icon={Save} disabled={busy || !dirty} onClick={() => save(draft)}>{t('layout.save')}</Button>
        {dirty && lay.saved && <Button size="sm" variant="ghost" disabled={busy} onClick={() => choose('saved')}>{t('layout.discard')}</Button>}
        {lay.saved && !dirty && <Button size="sm" variant="ghost" disabled={busy} onClick={() => save(null)}>{t('layout.remove')}</Button>}
      </>}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <Tabs value={src === 'custom' ? null : src} onChange={choose} items={sources.map((s) => ({ value: s.value, label: s.label }))} />
          {src === 'custom' && <Badge tone="secondary">{t('layout.src.custom')}</Badge>}
          {isSuggestion && dirty && <SuggestionTag />}
          {src === 'ds' && <span className="small muted">{t('layout.src.ds.d', { n: grid.layout.breakpoints.length })}</span>}
        </div>
        <div className="tabs layout-bps" role="tablist" ref={bpThumb} aria-label={t('layout.breakpoints')}>
          {draft.breakpoints.map((b, i) => (
            <button key={`${b.name}-${i}`} type="button" role="tab" className="tab" aria-selected={i === bpIdx} onClick={() => setBpIdx(i)}>
              {b.name}<span className="count">{b.min}+</span>
            </button>
          ))}
        </div>
        <div className="layout-fields">
          {field('min', t('layout.f.min'), { min: 0 })}
          {field('columns', t('layout.f.columns'), { min: 1, max: 24 })}
          {field('gutter', t('layout.f.gutter'))}
          {field('margin', t('layout.f.margin'))}
          {field('container', t('layout.f.container'), { min: 200, placeholder: t('layout.f.fluid') })}
        </div>
        <LayoutPreview bp={bp} refW={Math.max(...draft.breakpoints.map(screenOf))} />
      </div>
    </Card>
  );
}

function GridSkeleton({ title, tall }) {
  return (
    <Card title={title}>
      <SkeletonGate className="stack" >
        <Skeleton w="40%" h={14} /><Skeleton w="70%" h={10} />
        <div className="row" style={{ gap: 6 }}>{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} w={44} h={22} />)}</div>
        {tall && <Skeleton h={180} radius="var(--radius-md)" />}
      </SkeletonGate>
    </Card>
  );
}
