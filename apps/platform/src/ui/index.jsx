import { Component as ReactComponent, useEffect, useId, useLayoutEffect, useRef, useState, Fragment } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { isColor } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';

export const Button = ({ variant = 'primary', size, icon: Icon, children, className = '', ...p }) => (
  <button className={`btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${!children ? 'btn-icon' : ''} ${className}`} {...p}>
    {Icon && <Icon aria-hidden />}{children}
  </button>
);
// Selo: ícone ou ponto de status ficam fora do texto (nunca cortados, sempre com espaço até o texto).
// Texto simples trunca quando não cabe, com o texto inteiro no title; conteúdo composto não é recortado.
// dot: 'on' (verde, conectado) | 'off' (vermelho) | 'warn' (laranja).
export const Badge = ({ tone, children, icon: Icon, dot, title }) => {
  const plain = typeof children === 'string' || typeof children === 'number';
  return (
    <span className={`badge ${tone ? `badge-${tone}` : ''}`} title={title ?? (plain ? String(children) : undefined)}>
      {dot && <span className={`status-dot ${dot}`} aria-hidden />}
      {Icon && <Icon aria-hidden />}
      <span className={plain ? 'badge-text' : 'badge-content'}>{children}</span>
    </span>
  );
};

export function Card({ title, description, action, children, footer, flush, className = '', ...p }) {
  return (
    <section className={`card ${className}`} {...p}>
      {(title || description) && (
        <header className={`card-header ${action ? 'row' : ''}`}>
          <div className="stack" style={{ gap: 4 }}>{title && <h3 className="card-title">{title}</h3>}{description && <p className="card-description">{description}</p>}</div>
          {action}
        </header>
      )}
      {children && <div className={`card-content ${flush ? 'flush' : ''}`}>{children}</div>}
      {footer && <footer className="card-footer">{footer}</footer>}
    </section>
  );
}

/* ---------- Indicador deslizante das abas ----------
   Um "trilho" (::before do .tabs) desliza até a aba selecionada em vez de ela trocar de fundo de uma vez.
   memoryKey: para abas que são desmontadas e montadas de novo a cada troca (ex.: a barra do mapa),
   guarda onde o indicador estava para ele deslizar do lugar certo. Sem memória, a 1ª posição entra sem animação. */
const thumbMemory = new Map();
export function useTabThumb(value, memoryKey) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const sel = el.querySelector('[aria-selected="true"]');
      return sel ? { x: sel.offsetLeft, w: sel.offsetWidth } : null;
    };
    const apply = (pos, animate) => {
      if (!pos) { el.classList.remove('has-thumb'); return; }
      el.classList.toggle('thumb-instant', !animate);
      el.style.setProperty('--thumb-x', `${pos.x}px`);
      el.style.setProperty('--thumb-w', `${pos.w}px`);
      el.classList.add('has-thumb');
      if (memoryKey) thumbMemory.set(memoryKey, pos);
    };
    const target = measure();
    const before = el.dataset.thumbReady ? null : memoryKey && thumbMemory.get(memoryKey);
    if (before && target && (before.x !== target.x || before.w !== target.w)) {
      apply(before, false);
      void el.offsetWidth; // fixa a posição antiga antes de animar para a nova
      apply(target, true);
    } else apply(target, !!el.dataset.thumbReady);
    el.dataset.thumbReady = '1';
    // tamanho mudou (idioma, contadores, largura da tela): reposiciona sem animar.
    // O ResizeObserver dispara uma vez ao ligar; se nada mudou, não mexe (senão cancelaria a transição em curso).
    const ro = new ResizeObserver(() => {
      const pos = measure();
      if (pos && `${pos.x}px` === el.style.getPropertyValue('--thumb-x') && `${pos.w}px` === el.style.getPropertyValue('--thumb-w')) return;
      apply(pos, false);
    });
    [...el.children].forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  }, [value, memoryKey]);
  // Teclado (padrão WAI-ARIA de abas/radiogroup): o Tab entra só pela aba selecionada (roving tabindex);
  // setas ←/→ (e ↑/↓) passam para a vizinha e já a selecionam; Home/End vão para a primeira/última.
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const items = () => [...el.querySelectorAll(':scope > [role="tab"], :scope > [role="radio"]')].filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true');
    const all = items();
    const sel = all.find((b) => b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-checked') === 'true');
    all.forEach((b) => { b.tabIndex = !sel || b === sel ? 0 : -1; });
    // grupo recriado a cada troca (ex.: barra do mapa): se o teclado estava nele, devolve o foco à aba nova
    if (memoryKey && thumbMemory.get(`${memoryKey}:focus`)) { thumbMemory.delete(`${memoryKey}:focus`); sel?.focus(); }
    const onKey = (e) => {
      const list = items();
      const i = list.indexOf(document.activeElement);
      if (i < 0) return;
      const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      if (memoryKey) thumbMemory.set(`${memoryKey}:focus`, true);
      const target = list[(next + list.length) % list.length];
      target.focus();
      target.click();
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [value, memoryKey]);
  return ref;
}

export const Tabs = ({ value, onChange, items }) => {
  const ref = useTabThumb(value);
  return (
  <div className="tabs" role="tablist" ref={ref}>
    {items.map((it) => (
      <button key={it.value} role="tab" className="tab" aria-selected={value === it.value} onClick={() => onChange(it.value)}>
        {it.label}{it.count != null && <span className="count">{it.count}</span>}
      </button>
    ))}
  </div>
  );
};

export const Switch = ({ checked, onChange, label }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />
);

export const Select = ({ value, onChange, options, className = '', ...p }) => (
  <select className={`select ${className}`} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...p}>
    {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);

export const Field = ({ label, hint, children, id }) => (
  <div className="field"><label htmlFor={id}>{label}</label>{children}{hint && <span className="hint">{hint}</span>}</div>
);

export const Swatch = ({ value, large }) => (
  <span className={`swatch ${large ? 'lg' : ''}`} title={String(value)}><i style={{ background: isColor(value) ? value : 'transparent' }} /></span>
);

const ICONS = { danger: AlertCircle, success: CheckCircle2, warning: AlertTriangle, info: Info };
export const Alert = ({ tone = 'info', title, children }) => {
  const Icon = ICONS[tone];
  return <div className={`alert alert-${tone}`} role="status"><Icon aria-hidden /><div className="title">{title}</div>{children && <div className="desc">{children}</div>}</div>;
};

// Estado vazio: o ícone fica numa "pastilha" com halo e o quadro ganha um brilho suave vindo de cima —
// destaque sem cor de estado (vazio não é erro nem aviso) e dentro da paleta neutra da plataforma.
export const Empty = ({ icon: Icon, title, children }) => (
  <div className="empty">
    {Icon && <span className="empty-icon" aria-hidden><Icon /></span>}
    <strong className="empty-title">{title}</strong>
    <div>{children}</div>
  </div>
);

export function Dialog({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>{children}<div className="row" style={{ justifyContent: 'flex-end' }}>{footer}</div>
      </div>
    </div>
  );
}

export function ContrastBadge({ c }) {
  const { t } = useStudio();
  if (!c) return null;
  if (c.exempt) return <Badge tone="secondary">{c.ratio}:1 {t('ui.exempt')}</Badge>;
  return <Badge tone={c.pass ? 'success' : 'danger'}>{c.ratio}:1 {c.pass ? c.level : `< ${c.min}`}</Badge>;
}

export function DiffKind({ kind }) {
  const { t } = useStudio();
  const map = { added: ['success', 'ui.diff.added'], removed: ['danger', 'ui.diff.removed'], changed: ['warning', 'ui.diff.changed'] };
  const [tone, label] = map[kind];
  return <Badge tone={tone}>{t(label)}</Badge>;
}

export const BumpBadge = ({ bump }) => <Badge tone={bump === 'major' ? 'danger' : bump === 'minor' ? 'info' : bump === 'patch' ? 'success' : 'secondary'}>semver: {bump}</Badge>;

/**
 * Texto do catálogo com marcação mínima: **negrito** e `código`.
 * Permite traduzir a frase inteira sem quebrá-la em pedaços.
 */
export function Rich({ text }) {
  const parts = String(text ?? '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <Fragment key={i}>{p}</Fragment>));
}

/* ---------- Número com entrada em cortina (curtain call) ----------
   Cada caractere sobe por trás de uma máscara, em cascata da esquerda para a direita, e desacelera ao chegar.
   Quando o valor muda, a casa que mudou entra de novo; as outras ficam paradas.
   Leitores de tela recebem só o valor final. Com "reduzir movimento", aparece direto (regra no CSS). */
const CURTAIN_STAGGER = 55; // ms entre um caractere e o próximo

export function CurtainNumber({ value, className = '' }) {
  const text = String(value ?? '—');
  return (
    <span className={`curtain ${className}`}>
      <span className="sr-only">{text}</span>
      <span className="curtain-cells" aria-hidden>
        {[...text].map((ch, i) => {
          const pos = text.length - i; // posição a partir da direita: de 9 para 10 as casas não embaralham
          return (
            <span key={pos} className="curtain-cell">
              <span key={ch} className="curtain-char" style={{ animationDelay: `${i * CURTAIN_STAGGER}ms` }}>{ch}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

/* ---------- Carregando: skeleton só quando demora ----------
   Abaixo de SKELETON_DELAY o conteúdo chega antes de o olho notar: mostrar skeleton aí só pisca.
   Enquanto espera, o skeleton já ocupa o espaço (invisível), então a página não pula nem quando ele aparece
   nem quando o conteúdo chega. Depois do atraso, ele entra com fade e o brilho percorre os blocos. */
export const SKELETON_DELAY = 250;
export function useDelayed(active, ms = SKELETON_DELAY) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!active) { setShow(false); return undefined; }
    const id = setTimeout(() => setShow(true), ms);
    return () => clearTimeout(id);
  }, [active, ms]);
  return show;
}

// Um bloco cinza com brilho. w/h aceitam número (px) ou texto CSS; round = círculo.
export const Skeleton = ({ w = '100%', h = 12, round = false, radius, style }) => (
  <span className={`sk-block ${round ? 'round' : ''}`} style={{ width: w, height: h, borderRadius: radius, ...style }} />
);

// Envolve um skeleton: invisível (mas ocupando espaço) até o atraso; aria-busy para leitores de tela.
export function SkeletonGate({ label, className = '', as: Tag = 'div', children }) {
  const { t } = useStudio();
  const show = useDelayed(true);
  return (
    <Tag className={`sk-gate ${show ? 'sk-in' : 'sk-wait'} ${className}`} aria-busy="true" aria-label={label ?? t('app.loading')}>
      {children}
    </Tag>
  );
}

// Valor que ainda está chegando: mostra o skeleton (com o mesmo atraso) no lugar dele.
export const Pending = ({ loading, sk, children }) => (loading ? <SkeletonGate as="span">{sk}</SkeletonGate> : children);

// Página genérica carregando (cabeçalho + dois cartões), para rotas sem skeleton próprio
export const PageSkeleton = () => (
  <SkeletonGate className="page">
    <div className="page-header"><div className="stack" style={{ gap: 8 }}><Skeleton w={180} h={26} /><Skeleton w={420} h={12} style={{ maxWidth: '100%' }} /></div></div>
    {[0, 1].map((i) => (
      <div key={i} className="card"><div className="card-header"><Skeleton w="30%" h={14} /><Skeleton w="55%" h={10} /></div>
        <div className="card-content stack" style={{ gap: 12 }}>{[80, 65, 72, 50].map((w, j) => <Skeleton key={j} w={`${w}%`} h={12} />)}</div></div>
    ))}
  </SkeletonGate>
);

/* ---------- Barreira de erro por página ----------
   Sem ela, um erro de renderização em qualquer página deixa o app inteiro em branco.
   Com ela, só a área da página mostra o aviso; menu e topo continuam funcionando.
   Volta sozinha ao trocar de rota (a chave muda). */
class PageErrorBoundary extends ReactComponent {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('[DS Studio] erro na página', error, info?.componentStack); }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return this.props.fallback(error, () => this.setState({ error: null }));
  }
}

export function PageBoundary({ children, onHome }) {
  const { t } = useStudio();
  return (
    <PageErrorBoundary fallback={(error, retry) => (
      <div className="page">
        <div className="alert alert-danger" role="alert">
          <AlertCircle aria-hidden />
          <div className="title">{t('app.crash')}</div>
          <div className="desc stack" style={{ gap: 12 }}>
            <span>{t('app.crash.d')}</span>
            <code className="crash-detail">{String(error?.message ?? error)}</code>
            <div className="row" style={{ gap: 8 }}>
              <Button size="sm" onClick={retry}>{t('app.crash.retry')}</Button>
              <Button size="sm" variant="outline" onClick={onHome}>{t('app.crash.home')}</Button>
            </div>
          </div>
        </div>
      </div>
    )}>{children}</PageErrorBoundary>
  );
}

// Etiqueta "Tema analisado: marca · modo · trocar": o seletor fica só na página Temas
export function ActiveThemeChip() {
  const { brand, mode, t } = useStudio();
  if (!brand) return null;
  return (
    <span className="active-theme small muted">
      <Rich text={t('app.dsTheme.chip', { theme: `${brand} · ${mode}` })} />
      {' · '}<a href="#/themes" className="link">{t('app.dsTheme.change')}</a>
    </span>
  );
}

/* ---------- Tooltip ----------
   Modo normal: balão no visual da plataforma, no hover e no foco por teclado (Esc fecha), desenhado direto no body
   (portal) para não ser cortado por cartões com overflow. Modo de acessibilidade: o title nativo, que segue o sistema.
   Uso: Tooltip com text e uma função filha que recebe as props (tip) e as espalha no elemento alvo. */
export function Tooltip({ text, children }) {
  const { a11y } = useStudio();
  const [pos, setPos] = useState(null);
  const id = useId();
  if (!text) return children({});
  if (a11y) return children({ title: text });
  const show = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150); // não sai da janela
    setPos({ x, y: r.top });
  };
  const hide = () => setPos(null);
  return (
    <>
      {children({ onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide, onKeyDown: (e) => e.key === 'Escape' && hide(), 'aria-describedby': pos ? id : undefined })}
      {pos && createPortal(<div role="tooltip" id={id} className="tooltip" style={{ left: pos.x, top: pos.y }}>{text}</div>, document.body)}
    </>
  );
}
