// Visão geral — saúde do design system (medidor + medidas), mapa de temas e última alteração.
// Os dados vêm de GET /api/overview. Cor nunca carrega significado sozinha: todo estado tem ícone e texto.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, CircleDashed, GitCommitHorizontal, PencilLine, Layers, Minus, Plus, Maximize2, Minimize2, Scan } from 'lucide-react';
import { useStudio } from '../lib/store.jsx';
import { Card, Badge, Empty, CurtainNumber, useTabThumb, Skeleton, SkeletonGate, Tooltip } from '../ui/index.jsx';
import { navigate } from '../App.jsx';

// Faixas: em dia ≥ 95%, atenção ≥ 80%, crítico abaixo.
export const statusOf = (v) => (v == null ? 'none' : v >= 0.95 ? 'good' : v >= 0.8 ? 'warn' : 'bad');
const STATUS = {
  good: { icon: CheckCircle2, color: 'var(--success)' },
  warn: { icon: AlertTriangle, color: 'var(--warning)' },
  bad: { icon: XCircle, color: 'var(--destructive)' },
  none: { icon: CircleDashed, color: 'var(--muted-foreground)' },
};
// "há 3 h", "há 2 d": curto o bastante para caber num nó do mapa
export function since(iso, t) {
  if (!iso) return '—';
  const min = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  if (min < 60) return t('time.minutes', { n: min });
  if (min < 60 * 48) return t('time.hours', { n: Math.round(min / 60) });
  return t('time.days', { n: Math.round(min / 1440) });
}
const pct = (v) => (v == null ? '—' : `${Math.floor(v * 100)}%`); // arredonda para baixo: 99,6% não é 100%

/* ---------- Medidor geral (meio círculo) ---------- */
export function Gauge({ value, label }) {
  const { t } = useStudio();
  const s = statusOf(value);
  const { icon: Icon, color } = STATUS[s];
  const r = 76, cx = 96, cy = 92, len = Math.PI * r;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  return (
    <div className="gauge" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value == null ? undefined : Math.floor(value * 100)} aria-label={label}>
      <svg viewBox="0 0 192 104" width="192" height="104" aria-hidden>
        {/* trilho: um passo mais claro da mesma cor do estado */}
        <path d={arc} fill="none" stroke={s === 'none' ? 'var(--muted)' : `color-mix(in srgb, ${color} 16%, var(--card))`} strokeWidth="12" strokeLinecap="round" />
        {value != null && value > 0 && <path className="gauge-arc" d={arc} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${len * value} ${len}`} style={{ '--gauge-dash': len * value }} />}
      </svg>
      <div className="gauge-value"><CurtainNumber value={pct(value)} /></div>
      <div className="gauge-status" style={{ color: s === 'none' ? undefined : color }}><Icon size={14} aria-hidden />{t(`ov.health.status.${s}`)}</div>
    </div>
  );
}

/* ---------- Lista de medidas (uma barra por medida) ---------- */
const MEASURES = ['figmaRepo', 'figmaCode', 'governance', 'contrast', 'codeAdoption'];
const HOW = { noFigmaRead: 'figma', noReconcile: 'diagnostics', noTokens: 'figma', noComponents: 'components', noContrastPairs: 'components', noCodeDiagnostic: 'diagnostics', noStylesRead: 'diagnostics' };

function detailOf(key, m, t) {
  if (m.value == null) return t(`ov.health.reason.${m.reason}`, { source: m.source ?? '—' });
  const when = m.at ? ` · ${since(m.at, t)}` : '';
  const who = m.by ? ` · ${m.by}` : '';
  switch (key) {
    case 'figmaRepo': return t('ov.health.d.figmaRepo', { same: m.same, diff: m.added + m.changed + m.removed, unmapped: m.unmapped }) + when;
    case 'figmaCode': return t('ov.health.d.figmaCode', { equal: m.equal, different: m.different, onlyFigma: m.onlyFigma, lib: m.lib ?? '—' }) + who + when;
    case 'governance': return t('ov.health.d.governance', { ok: m.tokens - m.withErrors, n: m.tokens, warnings: m.warnings });
    case 'contrast': return t('ov.health.d.contrast', { pass: m.pass, n: m.total });
    case 'codeAdoption': return t('ov.health.d.codeAdoption', { hardcoded: m.hardcoded, lib: m.source ?? '—' }) + who + when;
    default: return '';
  }
}

export function MeterList({ scores }) {
  const { t } = useStudio();
  return (
    <ul className="meter-list">
      {MEASURES.map((k, i) => {
        const m = scores[k] ?? { value: null };
        const s = statusOf(m.value);
        const { icon: Icon, color } = STATUS[s];
        return (
          <li key={k} className={`meter-row ${s}`}>
            <div className="meter-head">
              <span className="meter-name">{t(`ov.health.m.${k}`)}</span>
              <span className="meter-figure"><Icon size={14} aria-hidden style={{ color: s === 'none' ? undefined : color }} /><CurtainNumber value={pct(m.value)} /></span>
            </div>
            <div className="meter-bar" role="meter" aria-label={t(`ov.health.m.${k}`)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.value == null ? undefined : Math.floor(m.value * 100)}
              style={{ '--meter-color': color, '--meter-track': s === 'none' ? 'var(--muted)' : `color-mix(in srgb, ${color} 16%, var(--card))` }}>
              {m.value != null && <i style={{ width: `${Math.max(m.value * 100, 1)}%`, '--i': i }} />}
            </div>
            <div className="meter-detail">
              {detailOf(k, m, t)}
              {m.value == null && HOW[m.reason] && <> · <button className="link" onClick={() => navigate(HOW[m.reason])}>{t('ov.health.how')}</button></>}
              {k === 'figmaCode' && m.report && <> · <button className="link" onClick={() => navigate('diagnostics')}>{t('ov.health.seeReport')}</button></>}
              {k === 'governance' && m.errors > 0 && <> · <button className="link" onClick={() => navigate('tokens/error')}>{t('ov.health.seeErrors')}</button></>}
              {k === 'governance' && !m.errors && m.warnings > 0 && <> · <button className="link" onClick={() => navigate('tokens/warning')}>{t('ov.health.seeWarnings')}</button></>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function HealthCard({ data }) {
  const { t } = useStudio();
  return (
    <Card title={t('ov.health')} description={t('ov.health.d')}>
      <div className="health">
        <div className="stack" style={{ justifyItems: 'center', gap: 4 }}>
          <Gauge value={data.overall} label={t('ov.health')} />
          <span className="small muted">{t('ov.health.measured', { n: data.measured, of: data.of })}</span>
        </div>
        <MeterList scores={data.scores} />
      </div>
    </Card>
  );
}

/* ---------- Última alteração ---------- */
const initials = (name) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
export const Avatar = ({ name }) => <span className="avatar" aria-hidden>{initials(name)}</span>;

function whoText(last, t) {
  if (!last) return t('ov.last.unknown');
  return last.by || (last.uncommitted ? t('ov.last.you') : t('ov.last.unknown'));
}

export function LastChangeCard({ data }) {
  const { t } = useStudio();
  const last = data.last;
  return (
    <Card title={t('ov.last')} description={t('ov.last.d')}>
      {last ? (
        <div className="stack" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 12 }}>
            <Avatar name={whoText(last, t)} />
            <div className="stack" style={{ gap: 0, minWidth: 0, flex: 1 }}>
              <strong className="truncate" title={whoText(last, t)}>{whoText(last, t)}</strong>
              <span className="small muted" title={last.at ? new Date(last.at).toLocaleString() : undefined}>{since(last.at, t)}</span>
            </div>
          </div>
          {last.uncommitted
            ? <div className="row small" style={{ gap: 8 }}><Badge tone="warning" icon={PencilLine}>{t('ov.last.uncommitted')}</Badge><span className="muted">{t('ov.last.files', { n: last.files })}</span></div>
            : <div className="row small" style={{ gap: 8, minWidth: 0 }}><Badge tone="secondary" icon={GitCommitHorizontal}><span className="mono">{last.hash}</span></Badge><span className="truncate" title={last.subject}>{last.subject}</span></div>}
          {data.shared?.last && (
            <div className="small muted" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              {t('ov.last.base', { who: whoText(data.shared.last, t), when: since(data.shared.last.at, t) })}
            </div>
          )}
        </div>
      ) : <p className="small muted">{t('ov.last.noRepo')}</p>}
    </Card>
  );
}

const tokensText = (n, t) => t(n === 1 ? 'ov.tree.token' : 'ov.tree.tokens', { n });

/* ---------- Mapa de temas (árvore de derivação) ---------- */
// Nenhum texto pode depender de caber: nomes truncam (com o texto inteiro no title) e os modos mostram no máximo 3 + "+n".
const MAX_PILLS = 3;
function ModePills({ modes, t }) {
  const shown = modes.slice(0, MAX_PILLS);
  const rest = modes.slice(MAX_PILLS);
  return (
    <div className="node-line node-modes">
      {shown.map((m) => (
        <span key={m.mode} className={`mode-pill truncate ${m.own ? 'own' : ''}`} title={t(m.own ? 'ov.tree.mode.own' : 'ov.tree.mode.inherited', { mode: m.mode })}>{m.mode}</span>
      ))}
      {rest.length > 0 && <span className="mode-pill more" title={rest.map((m) => m.mode).join(', ')}>+{rest.length}</span>}
    </div>
  );
}
const NODE_W = 232, NODE_H = 112, LAYER_W = 184, LAYER_H = 92, GAP_X = 40, GAP_Y = 14;
const ZOOM_MIN = 0.3, ZOOM_MAX = 1.5;
const PAD = 24, SEC_PAD = 16, SEC_HEAD = 40;

// Árvore das marcas: x = profundidade, y = linha (pais centrados nos filhos).
function layoutTree(themes) {
  const byParent = new Map();
  for (const th of themes) {
    const p = th.error ? null : th.extends; // tema com pai inválido vira raiz (e aparece com erro)
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(th);
  }
  const pos = new Map();
  let row = 0;
  const place = (th, depth) => {
    const kids = byParent.get(th.id) ?? [];
    kids.forEach((k) => place(k, depth + 1));
    const y = kids.length ? (pos.get(kids[0].id).y + pos.get(kids.at(-1).id).y) / 2 : row++;
    pos.set(th.id, { x: depth, y });
  };
  (byParent.get(null) ?? []).forEach((r) => place(r, 0));
  const cols = Math.max(1, ...[...pos.values()].map((p) => p.x + 1));
  return { pos, rows: Math.max(row, 1), cols };
}

// Vista Código: o fluxo inteiro, da esquerda para a direita, na ordem em que um tema é montado (o último vence):
// Primitivos → Fundação → [Marcas: raiz → derivados] → Semânticos (um por modo) → Ajustes do modo → Componentes.
// O modo só aparece a partir dos semânticos: antes disso, um valor só para todos os modos.
function layoutFlow(themes, modes) {
  const { pos, rows, cols } = layoutTree(themes);
  const modeN = Math.max(1, modes.length);
  const secW = cols * NODE_W + (cols - 1) * GAP_X + 2 * SEC_PAD;
  const secH = SEC_HEAD + rows * NODE_H + (rows - 1) * GAP_Y + SEC_PAD;
  const modesH = modeN * LAYER_H + (modeN - 1) * GAP_Y;
  const contentH = Math.max(secH, modesH, LAYER_H);
  const cy = PAD + contentH / 2;
  const R = {};
  const at = (left, top, w = LAYER_W, h = LAYER_H) => ({ left, top, w, h });
  R.prim = at(PAD, cy - LAYER_H / 2);
  R.found = at(R.prim.left + LAYER_W + GAP_X, cy - LAYER_H / 2);
  R.section = at(R.found.left + LAYER_W + GAP_X, cy - secH / 2, secW, secH);
  for (const [id, p] of pos) R[id] = at(R.section.left + SEC_PAD + p.x * (NODE_W + GAP_X), R.section.top + SEC_HEAD + p.y * (NODE_H + GAP_Y), NODE_W, NODE_H);
  const col = (n) => R.section.left + secW + GAP_X + (n - 1) * (LAYER_W + GAP_X);
  modes.forEach((m, i) => {
    const top = cy - modesH / 2 + i * (LAYER_H + GAP_Y);
    R[`sem:${m}`] = at(col(1), top);
    R[`adj:${m}`] = at(col(2), top);
  });
  R.comp = at(col(3), cy - LAYER_H / 2);
  return { R, width: R.comp.left + LAYER_W + PAD, height: contentH + 2 * PAD };
}
const curve = (a, b) => {
  const x1 = a.left + a.w, y1 = a.top + a.h / 2, x2 = b.left, y2 = b.top + b.h / 2, mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
};

function LayerCard({ id, title, detail, mode, noMode, rect, dim, setHover, t }) {
  return (
    <div className={`map-node layer ${dim}`} style={{ left: rect.left, top: rect.top, width: rect.w, height: rect.h }} tabIndex={0}
      onMouseEnter={() => setHover(id)} onFocus={() => setHover(id)} onBlur={() => setHover(null)}>
      <div className="node-line node-head"><Layers size={14} aria-hidden style={{ flex: 'none' }} /><strong className="truncate" title={title}>{title}</strong></div>
      <div className="node-line small muted"><span className="truncate" title={detail}>{detail}</span></div>
      <div className="node-line">
        {mode ? <span className="mode-pill own truncate" title={t('ov.flow.mode.d', { mode })}>{mode}</span>
          : noMode && <span className="mode-pill none" title={t('ov.stage.noMode.d')}>{t('ov.stage.noMode')}</span>}
      </div>
    </div>
  );
}

function CodeBoard({ data, toolbar }) {
  const { t, setBrand, brand } = useStudio();
  const [hover, setHover] = useState(null);
  const modes = data.shared?.modes ?? [];
  const flow = data.flow;
  const { R, width, height } = useMemo(() => layoutFlow(data.themes, modes), [data.themes, modes]);
  const byId = useMemo(() => new Map(data.themes.map((th) => [th.id, th])), [data.themes]);

  // Destaque. Tema: a cadeia, os descendentes e o caminho inteiro de camadas.
  // Semântico de um modo: só o caminho daquele modo. Ajuste de modo: os temas que têm esse ajuste.
  const lit = useMemo(() => {
    if (!hover || ['prim', 'section', 'found', 'comp'].includes(hover)) return null;
    const set = new Set(['prim', 'section', 'found', 'comp']);
    const path = (m) => { set.add(`sem:${m}`); set.add(`adj:${m}`); };
    if (hover.startsWith('sem:') || hover.startsWith('adj:')) {
      const m = hover.slice(4);
      path(m);
      const only = hover.startsWith('adj:') ? new Set(flow?.brandMode.find((x) => x.mode === m)?.themes ?? []) : null;
      data.themes.forEach((th) => { if (!only || only.has(th.id)) set.add(th.id); });
      return set;
    }
    modes.forEach(path);
    for (const id of byId.get(hover)?.chain ?? [hover]) set.add(id);
    const walk = (id) => data.themes.filter((c) => c.extends === id).forEach((c) => { set.add(c.id); walk(c.id); });
    walk(hover);
    return set;
  }, [hover, byId, data.themes, modes, flow]);
  const dim = (id) => (lit && !lit.has(id) ? 'dim' : '');

  const edges = [
    ['prim', 'found', 'flow'], ['found', 'section', 'flow'],
    ...modes.flatMap((m) => [['section', `sem:${m}`, 'flow'], [`sem:${m}`, `adj:${m}`, 'flow'], [`adj:${m}`, 'comp', 'flow']]),
    ...data.themes.filter((th) => !th.error && th.extends && R[th.extends]).map((th) => [th.extends, th.id, 'extends']),
  ];
  const open = (id) => { setBrand(id); navigate('themes'); };


  const brandMode = (m) => flow?.brandMode.find((x) => x.mode === m) ?? { tokens: 0, themes: [] };

  return (
    <>
      {!data.figmaMap && (
        <div className="map-note small">
          <span className="muted">{t('ov.map.noFigma')}</span>
          <Tooltip text={t('ov.map.createInFigma.d')}>{(tip) => (
            <span className="map-evolution" tabIndex={0} {...tip}><span className="mode-pill none">{t('ov.map.createInFigma')}</span></span>
          )}</Tooltip>
        </div>
      )}
      {!data.themes.length ? <Empty icon={Layers} title={t('ov.tree.empty')} /> : (
        <Board width={width} height={height} toolbar={toolbar} legend={<><span><i className="leg solid" />{t('ov.tree.legend.extends')}</span><span><i className="leg flow" />{t('ov.tree.legend.flow')}</span></>} onLeave={() => setHover(null)}>
            {/* quadro das marcas (como uma section do FigJam) */}
            <div className={`map-section ${dim('section')}`} style={{ left: R.section.left, top: R.section.top, width: R.section.w, height: R.section.h }}>
              <div className="map-section-label">
                <strong>{t('ov.stage.brand')}</strong>
                <span className="muted">{t(flow?.brand.themes === 1 ? 'ov.stage.brand.one' : 'ov.stage.brand.d', { n: flow?.brand.themes ?? data.themes.length, derived: flow?.brand.derived ?? 0 })}</span>
                <span className="mode-pill none" title={t('ov.stage.noMode.d')}>{t('ov.stage.noMode')}</span>
              </div>
            </div>

            <svg className="map-edges" width={width} height={height} aria-hidden>
              <defs>
                <marker id="map-start" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="4" markerHeight="4" orient="auto"><circle cx="4" cy="4" r="3" className="dot" /></marker>
                <marker id="map-start-on" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="4" markerHeight="4" orient="auto"><circle cx="4" cy="4" r="3" className="dot on" /></marker>
              </defs>
              {edges.map(([a, b, kind]) => {
                if (!R[a] || !R[b]) return null;
                const on = lit && lit.has(a) && lit.has(b);
                return <path key={`${a}>${b}`} d={curve(R[a], R[b])} className={`${kind} ${on ? 'on' : ''} ${lit && !on ? 'dim' : ''}`}
                  markerStart={kind === 'flow' ? `url(#${on ? 'map-start-on' : 'map-start'})` : undefined} />;
              })}
            </svg>

            <LayerCard id="prim" title={t('ov.stage.primitives')} detail={tokensText(flow?.primitives.tokens ?? 0, t)} noMode rect={R.prim} dim={dim('prim')} setHover={setHover} t={t} />
            <LayerCard id="found" title={t('ov.stage.foundation')} detail={tokensText(flow?.foundation.tokens ?? 0, t)} noMode rect={R.found} dim={dim('found')} setHover={setHover} t={t} />
            {/* marcas logo depois da Fundação: no HTML (e no Tab) na mesma ordem da leitura do mapa — coluna a coluna, de cima para baixo */}
            {[...data.themes].filter((th) => R[th.id]).sort((a, b) => R[a.id].left - R[b.id].left || R[a.id].top - R[b.id].top).map((th) => {
              const r = R[th.id];
              const isDefault = data.default?.brand === th.id;
              const who = whoText(th.last, t);
              return (
                <button key={th.id} type="button" className={`map-node ${dim(th.id)} ${brand === th.id ? 'current' : ''} ${th.error ? 'error' : ''}`} style={{ left: r.left, top: r.top }}
                  onMouseEnter={() => setHover(th.id)} onFocus={() => setHover(th.id)} onBlur={() => setHover(null)} onClick={() => open(th.id)}
                  aria-label={t('ov.tree.node.aria', { name: th.label, parent: th.extends ?? t('ov.stage.primitives'), n: th.overrides })}>
                  <div className="node-line node-head">
                    <strong className="truncate" title={th.label}>{th.label}</strong>
                    {th.label !== th.id && <span className="mono small muted truncate node-id" title={th.id}>{th.id}</span>}
                    {isDefault && <Badge tone="secondary">{t('ov.tree.default')}</Badge>}
                    {th.error && <Badge tone="danger" icon={XCircle}>{t('themes.invalidParent')}</Badge>}
                  </div>
                  <div className="node-line small muted"><span>{t(th.extends ? 'ov.tree.overrides' : 'ov.tree.own', { n: th.overrides })}</span></div>
                  <ModePills modes={th.modes} t={t} />
                  {th.last ? (
                    <div className="node-line node-who small muted" title={`${who} · ${th.last.at ? new Date(th.last.at).toLocaleString() : ''}`}>
                      <Avatar name={who} />
                      <span className="truncate">{who}</span>
                      <span className="node-when">· {th.last.uncommitted ? t('ov.last.uncommittedShort') : since(th.last.at, t)}</span>
                    </div>
                  ) : <div className="node-line small muted">{t('ov.tree.noHistory')}</div>}
                </button>
              );
            })}
            {modes.map((m) => (
              <LayerCard key={`sem:${m}`} id={`sem:${m}`} title={t('ov.flow.semantic')} mode={m}
                detail={tokensText(flow?.semantic.find((x) => x.mode === m)?.tokens ?? 0, t)} rect={R[`sem:${m}`]} dim={dim(`sem:${m}`)} setHover={setHover} t={t} />
            ))}
            {modes.map((m) => (
              <LayerCard key={`adj:${m}`} id={`adj:${m}`} title={t('ov.flow.brandMode')} mode={m}
                detail={`${tokensText(brandMode(m).tokens, t)} · ${t(brandMode(m).themes.length === 1 ? 'ov.stage.brandMode.one' : 'ov.stage.brandMode.d', { n: brandMode(m).themes.length })}`}
                rect={R[`adj:${m}`]} dim={dim(`adj:${m}`)} setHover={setHover} t={t} />
            ))}
            <LayerCard id="comp" title={t('ov.stage.components')} detail={tokensText(flow?.components.tokens ?? 0, t)} noMode rect={R.comp} dim={dim('comp')} setHover={setHover} t={t} />

        </Board>
      )}
    </>
  );
}

/* ---------- Quadro: barra (vista, legenda, zoom) + área com zoom e arraste, como no FigJam ---------- */
function Board({ width, height, toolbar, legend, onLeave, children }) {
  const { t } = useStudio();
  const frame = useRef(null);
  const scroller = useRef(null);
  const [avail, setAvail] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(null); // null = ajustar; nunca amplia além de 100% sozinho
  const [full, setFull] = useState(false);
  useEffect(() => {
    const el = scroller.current; if (!el) return undefined;
    const ro = new ResizeObserver(() => setAvail({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setAvail({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  // Tela cheia de verdade (Fullscreen API): o quadro ocupa a tela; Esc ou o botão saem.
  useEffect(() => {
    const on = () => { setFull(document.fullscreenElement === frame.current); setZoom(null); };
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen?.())?.catch?.(() => {});
  useEffect(() => { setZoom(null); }, [width, height]);
  // Ajustar: na página, pela largura; em tela cheia, pela largura e pela altura.
  const fitW = avail.w ? avail.w / width : 1;
  const fitH = full && avail.h ? avail.h / height : Infinity;
  const fit = avail.w ? Math.min(1, Math.max(ZOOM_MIN, Math.floor(Math.min(fitW, fitH) * 100) / 100)) : 1;
  const z = zoom ?? fit;
  const setZ = (v) => setZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(v * 10) / 10)));
  const drag = useRef(null);
  const onDown = (e) => {
    if (e.button !== 0 || e.target.closest('.map-node, .map-zoom, button, a')) return;
    const el = scroller.current;
    drag.current = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop };
    el.classList.add('grabbing');
  };
  const onMove = (e) => {
    const d = drag.current; if (!d) return;
    const el = scroller.current;
    el.scrollLeft = d.l - (e.clientX - d.x); el.scrollTop = d.t - (e.clientY - d.y);
  };
  const onUp = () => { drag.current = null; scroller.current?.classList.remove('grabbing'); };
  return (
    <div className={`map-frame ${full ? 'full' : ''}`} ref={frame}>
      <div className="map-toolbar">
        <div className="row map-toolbar-left">{toolbar}<div className="map-legend small muted">{legend}</div></div>
        <div className="map-zoom" role="group" aria-label={t('ov.map.zoom')}>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setZ(z - 0.1)} aria-label={t('ov.map.zoomOut')} title={t('ov.map.zoomOut')} disabled={z <= ZOOM_MIN}><Minus size={14} /></button>
          <span className="map-zoom-value" aria-live="polite">{Math.round(z * 100)}%</span>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setZ(z + 0.1)} aria-label={t('ov.map.zoomIn')} title={t('ov.map.zoomIn')} disabled={z >= ZOOM_MAX}><Plus size={14} /></button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setZoom(null)} aria-label={t('ov.map.fit')} title={t('ov.map.fit')} aria-pressed={zoom === null}><Scan size={14} /></button>
          <span className="map-zoom-sep" aria-hidden />
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={toggleFull} aria-label={t(full ? 'ov.map.exitFull' : 'ov.map.full')} title={t(full ? 'ov.map.exitFull' : 'ov.map.full')} aria-pressed={full}>
            {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>
      <div className="map-scroll" ref={scroller} onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onMouseLeave={onUp}>
        <div className="map-zoomed" style={{ width: width * z, height: height * z }}>
          <div className="map-canvas" style={{ width, height, transform: `scale(${z})` }} onMouseLeave={onLeave}>{children}</div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Vista Figma: as coleções como estão no Figma, agrupadas pelo mapeamento de dsp.config.json ---------- */
const GROUPS = ['foundation', 'brand', 'theme', 'components', 'unmapped', 'other'];
const CARD_W = 216, CARD_H = 108, GAP_IN = 12, ROWS_MAX = 6; // uma coluna por grupo: setas não cruzam cartões

function layoutFigma(cols) {
  const byGroup = Object.fromEntries(GROUPS.map((g) => [g, cols.filter((c) => c.group === g)]));
  // Componentes sempre aparece: vazio, vira o cartão desativado da evolução
  const shown = GROUPS.filter((g) => byGroup[g].length || g === 'components');
  const sections = shown.map((g) => {
    const n = Math.max(1, byGroup[g].length);
    const rows = Math.min(ROWS_MAX, n), ncols = Math.ceil(n / ROWS_MAX);
    return { g, rows, ncols, w: ncols * CARD_W + (ncols - 1) * GAP_IN + 2 * SEC_PAD, h: SEC_HEAD + rows * CARD_H + (rows - 1) * GAP_IN + SEC_PAD };
  });
  const contentH = Math.max(...sections.map((x) => x.h));
  const cy = PAD + contentH / 2;
  const R = {};
  let x = PAD;
  for (const sec of sections) {
    R[`sec:${sec.g}`] = { left: x, top: cy - sec.h / 2, w: sec.w, h: sec.h };
    const list = byGroup[sec.g].length ? byGroup[sec.g] : [{ name: '__none' }];
    list.forEach((c, i) => {
      const col = Math.floor(i / ROWS_MAX), row = i % ROWS_MAX;
      R[`col:${sec.g === 'components' && c.name === '__none' ? '__components' : c.name}`] = {
        left: x + SEC_PAD + col * (CARD_W + GAP_IN), top: cy - sec.h / 2 + SEC_HEAD + row * (CARD_H + GAP_IN), w: CARD_W, h: CARD_H,
      };
    });
    x += sec.w + GAP_X;
  }
  return { R, sections, width: x - GAP_X + PAD, height: contentH + 2 * PAD };
}

function FigmaBoard({ data, toolbar }) {
  const { t } = useStudio();
  const map = data.figmaMap;
  const [hover, setHover] = useState(null);
  const { R, sections, width, height } = useMemo(() => layoutFigma(map.collections), [map]);
  const lit = useMemo(() => {
    if (!hover) return null;
    const set = new Set([hover]);
    for (const l of map.links) {
      if (`col:${l.from}` === hover) set.add(`col:${l.to}`);
      if (`col:${l.to}` === hover) set.add(`col:${l.from}`);
    }
    return set;
  }, [hover, map]);
  const dim = (id) => (lit && !lit.has(id) ? 'dim' : '');
  const hasComponents = map.collections.some((c) => c.group === 'components');
  const themeSec = R['sec:theme'];
  const ws = data.workspaceName;
  const mid = (a, b) => ({ x: (a.left + a.w + b.left) / 2, y: (a.top + a.h / 2 + b.top + b.h / 2) / 2 });

  return (
    <>
      <div className="map-note small muted">{t('ov.map.figmaFrom', { file: map.fileName ?? '—', when: since(map.at, t) })}</div>
      <Board width={width} height={height} toolbar={toolbar} onLeave={() => setHover(null)}
        legend={<><span><i className="leg flow" />{t('ov.map.legend.alias')}</span><span><i className="leg dashed" />{t('ov.map.legend.expected')}</span></>}>
        {sections.map((sec) => (
          <div key={sec.g} className={`map-section ${sec.g === 'components' && !hasComponents ? 'disabled' : ''}`} style={{ left: R[`sec:${sec.g}`].left, top: R[`sec:${sec.g}`].top, width: sec.w, height: sec.h }}>
            <div className="map-section-label"><strong>{t(`ov.map.group.${sec.g}`)}</strong></div>
          </div>
        ))}
        <svg className="map-edges" width={width} height={height} aria-hidden>
          <defs>
            <marker id="fig-start" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="4" markerHeight="4" orient="auto"><circle cx="4" cy="4" r="3" className="dot" /></marker>
            <marker id="fig-start-on" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="4" markerHeight="4" orient="auto"><circle cx="4" cy="4" r="3" className="dot on" /></marker>
          </defs>
          {/* a ligação começa (bolinha) na coleção apontada (base) e chega em quem usa os alias */}
          {map.links.map((l) => {
            const a = R[`col:${l.to}`], b = R[`col:${l.from}`];
            if (!a || !b) return null;
            const on = lit && lit.has(`col:${l.to}`) && lit.has(`col:${l.from}`);
            return <path key={`${l.to}>${l.from}`} d={curve(a, b)} className={`flow ${on ? 'on' : ''} ${lit && !on ? 'dim' : ''}`} markerStart={`url(#${on ? 'fig-start-on' : 'fig-start'})`} />;
          })}
          {!hasComponents && themeSec && R['col:__components'] && <path d={curve(themeSec, R['col:__components'])} className="expected" />}
        </svg>
        {map.links.map((l) => {
          const a = R[`col:${l.to}`], b = R[`col:${l.from}`];
          if (!a || !b) return null;
          const m = mid(a, b);
          return <span key={`lbl:${l.to}>${l.from}`} className={`map-edge-label ${lit && !(lit.has(`col:${l.to}`) && lit.has(`col:${l.from}`)) ? 'dim' : ''}`} style={{ left: m.x, top: m.y }}>{t('ov.map.edge', { n: l.aliases })}</span>;
        })}

        {map.collections.map((c) => {
          const r = R[`col:${c.name}`];
          const id = `col:${c.name}`;
          return (
            <div key={c.name} className={`map-node layer figma ${dim(id)}`} style={{ left: r.left, top: r.top, width: r.w, height: r.h }} tabIndex={0}
              onMouseEnter={() => setHover(id)} onFocus={() => setHover(id)} onBlur={() => setHover(null)}>
              <div className="node-line node-head"><strong className="truncate" title={c.name}>{c.name}</strong></div>
              <div className="node-line small muted">
                <span className="truncate" title={t('ov.map.counts.d', { n: c.variables, alias: c.alias, raw: c.raw, internal: c.internal })}>
                  {t('ov.map.vars', { n: c.variables })} · {t('ov.map.alias', { n: c.alias })}{c.internal ? ` (${t('ov.map.internal', { n: c.internal })})` : ''}
                </span>
              </div>
              <ModePills modes={c.modes.map((m) => ({ mode: m, own: true }))} t={t} />
              <div className="node-line small">
                {c.group === 'unmapped' ? <span className="muted truncate" title={t('ov.map.unmapped.d')}>{t('ov.map.unmapped.d')}</span>
                  : !c.issues.errors && !c.issues.warnings ? <span className="muted">{t('ov.map.clean')}</span>
                  : <>
                    {c.issues.errors > 0 && <button type="button" className="link node-issue error" onClick={() => navigate('tokens/error')}>{t('ov.map.errors', { n: c.issues.errors })}</button>}
                    {c.issues.warnings > 0 && <button type="button" className="link node-issue warning" onClick={() => navigate('tokens/warning')}>{t('ov.map.warnings', { n: c.issues.warnings })}</button>}
                  </>}
              </div>
            </div>
          );
        })}

        {!hasComponents && R['col:__components'] && (
          <Tooltip text={t('ov.map.noComponents.hint', { ws })}>{(tip) => (
            <div className="map-node layer disabled map-evolution" tabIndex={0} {...tip} style={{ left: R['col:__components'].left, top: R['col:__components'].top, width: CARD_W, height: CARD_H }}>
              <div className="node-line node-head"><strong className="truncate">{t('ov.map.componentTokens')}</strong></div>
              <div className="node-line small muted"><span className="truncate" title={t('ov.map.noComponents')}>{t('ov.map.noComponents')}</span></div>
              <div className="node-line"><span className="mode-pill none">{t('ov.map.evolution')}</span></div>
            </div>
          )}</Tooltip>
        )}
      </Board>
    </>
  );
}

/* ---------- Mapa: vista Figma (o que está no Figma, mesmo errado) e vista Código (como o tema é montado) ---------- */
export function ThemeTree({ data }) {
  const { t } = useStudio();
  const [view, setView] = useState(data.figmaMap ? 'figma' : 'code');
  const [dir, setDir] = useState(0); // 0 = carregou agora (sem animação); 1 = foi para a direita (Código); -1 = esquerda (Figma)
  const pick = (v) => { if (v === view) return; setDir(v === 'code' ? 1 : -1); setView(v); };
  const thumb = useTabThumb(view, 'map-view'); // a barra é remontada a cada troca: a memória faz o indicador deslizar
  const toolbar = (
    <div className="tabs map-view" role="radiogroup" aria-label={t('ov.map.view')} ref={thumb}>
      {['figma', 'code'].map((v) => (
        <button key={v} type="button" role="radio" aria-checked={view === v} aria-selected={view === v} className="tab" onClick={() => pick(v)}
          disabled={v === 'figma' && !data.figmaMap} title={v === 'figma' && !data.figmaMap ? t('ov.map.noFigma') : undefined}>
          {t(`ov.map.view.${v}`)}
        </button>
      ))}
    </div>
  );
  return (
    <Card title={t('ov.tree')} description={t(view === 'figma' ? 'ov.map.d.figma' : 'ov.tree.d')}>
      {/* troca de vista: o quadro novo entra deslizando do lado da aba escolhida, com fade */}
      <div key={view} className={dir ? 'map-swap' : undefined} style={dir ? { '--swap-dir': dir } : undefined}>
        {view === 'figma' && data.figmaMap ? <FigmaBoard data={data} toolbar={toolbar} /> : <CodeBoard data={data} toolbar={toolbar} />}
      </div>
    </Card>
  );
}

/* ---------- Carregando ----------
   O skeleton repete a estrutura real (mesmas classes de grade), para ocupar o mesmo espaço:
   quando os dados chegam, nada pula. Os títulos dos cartões já são conhecidos, então aparecem de verdade. */
function HealthSkeleton() {
  const { t } = useStudio();
  return (
    <Card title={t('ov.health')} description={t('ov.health.d')}>
      <div className="health">
        <div className="stack" style={{ justifyItems: 'center', gap: 4 }}>
          <div className="gauge sk-gauge" aria-hidden>
            <svg viewBox="0 0 192 104" width="192" height="104"><path d="M 20 92 A 76 76 0 0 1 172 92" fill="none" strokeWidth="12" strokeLinecap="round" /></svg>
            <Skeleton w={84} h={28} style={{ position: 'absolute', left: 54, top: 56 }} />
            <Skeleton w={64} h={10} style={{ position: 'absolute', left: 64, top: 100 }} />
          </div>
          <Skeleton w={120} h={10} />
        </div>
        <ul className="meter-list">
          {[38, 32, 30, 36, 28].map((w, i) => (
            <li key={i} className="meter-row">
              <div className="meter-head"><Skeleton w={`${w}%`} h={12} /><Skeleton w={40} h={12} /></div>
              <Skeleton h={8} style={{ margin: '6px 0 4px' }} />
              <Skeleton w={`${w + 24}%`} h={10} />
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function LastChangeSkeleton() {
  const { t } = useStudio();
  return (
    <Card title={t('ov.last')} description={t('ov.last.d')}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 12 }}>
          <Skeleton w={28} h={28} round />
          <div className="stack" style={{ gap: 6, flex: 1 }}><Skeleton w="45%" h={12} /><Skeleton w="25%" h={10} /></div>
        </div>
        <div className="row" style={{ gap: 8 }}><Skeleton w={110} h={22} /><Skeleton w="30%" h={10} /></div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}><Skeleton w="60%" h={10} /></div>
      </div>
    </Card>
  );
}

function MapSkeleton() {
  const { t } = useStudio();
  return (
    <Card title={t('ov.tree')} description={t('ov.tree.d')}>
      <div className="map-frame">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row" style={{ gap: 16 }}><Skeleton w={132} h={36} radius="var(--radius)" /><Skeleton w={110} h={10} /><Skeleton w={90} h={10} /></div>
          <Skeleton w={188} h={38} radius="var(--radius-md)" />
        </div>
        <div className="map-scroll sk-board">
          {/* posições em % da largura: os nós falsos cabem no quadro em qualquer tela */}
          {[[2, 40], [2, 62], [19, 40], [36, 30], [36, 58], [53, 30], [53, 58], [70, 44]].map(([x, y], i) => (
            <span key={i} className="sk-node" style={{ left: `${x}%`, top: `${y}%` }} />
          ))}
        </div>
      </div>
    </Card>
  );
}

// Parte do meio da Visão geral (saúde, última alteração e mapa)
export function OverviewSkeleton() {
  const { t } = useStudio();
  return (
    <SkeletonGate className="stack" label={t('ov.loading')}>
      <div className="grid grid-health"><HealthSkeleton /><LastChangeSkeleton /></div>
      <MapSkeleton />
    </SkeletonGate>
  );
}

// A página inteira, para quando nem a configuração chegou ainda (abertura do app)
export function OverviewPageSkeleton() {
  const { t } = useStudio();
  return (
    <SkeletonGate className="page page-overview" label={t('ov.loading')}>
      <div className="page-header"><div className="stack" style={{ gap: 8 }}><Skeleton w={180} h={26} /><Skeleton w={420} h={12} style={{ maxWidth: '100%' }} /></div></div>
      <div className="pipeline sk-pipeline">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="pipe-step"><Skeleton w={20} h={20} round /><Skeleton w="50%" h={12} /><Skeleton w="70%" h={10} /></div>)}
      </div>
      <div className="grid grid-health"><HealthSkeleton /><LastChangeSkeleton /></div>
      <MapSkeleton />
    </SkeletonGate>
  );
}
