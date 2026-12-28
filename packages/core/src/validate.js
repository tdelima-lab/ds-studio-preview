import { flatten, aliasTarget } from './tokens.js';
import { resolveTheme, layerOf, allThemes, normalizeThemes, themeChain, ownFiles, brandModeFile, isValidThemeId } from './themes.js';
import { componentSpec } from './component-doc.js';
import { parseAnyColor, toHex, deltaE2000 } from './color.js';

// Convenção de nomes por workspace (dsp.config.json → naming). Padrão: kebab-case minúsculo.
// camel: aceita camelCase (ex.: MUI, que espelha o objeto de tema do JS). privatePrefix: segmento interno, como "_states".
const NAMING = {
  kebab: /^[a-z0-9]+(-[a-z0-9]+)*$/,
  camel: /^[a-z0-9][a-zA-Z0-9]*$/,
};
const segmentOk = (seg, naming = {}) => {
  const re = NAMING[naming.case ?? 'kebab'] ?? NAMING.kebab;
  const p = naming.privatePrefix;
  return re.test(p && seg.startsWith(p) ? seg.slice(p.length) : seg);
};
const APPEARANCE = /(^|\.)(blue|red|green|violet|amber|gray|grey|light|dark)(\.|$)/;

// Comparação de valores diretos: só escalares (texto e número); composições (sombra, tipografia em objeto) ficam fora.
const isScalar = (v) => typeof v === 'string' || typeof v === 'number';
const scalarKey = (v) => String(v).trim().toLowerCase().replace(/\s+/g, ' ');
const rgbKey = ({ r, g, b }) => [r, g, b].map((x) => Math.round(x * 255)).join(',');
const colorKey = (c) => `${rgbKey(c)},${Math.round(c.a * 100)}`;

const issueKey = (i) => [i.rule, i.file ?? '', i.name ?? '', i.message].join('\0');
/**
 * Separa os problemas que já estavam no último commit dos que entraram agora.
 * Sem isso, 312 erros herdados de uma biblioteca parecem culpa de quem acabou de aplicar 143 tokens certos.
 */
export function splitIssues(before, now) {
  const seen = new Set(before.map(issueKey));
  return { fresh: now.filter((i) => !seen.has(issueKey(i))), known: now.filter((i) => seen.has(issueKey(i))) };
}

/**
 * Regras de governança do DS. Retorna [{ level: 'error'|'warning', rule, name, file, params, message }].
 * `rule` + `params` são o contrato: a interface traduz (issue.<rule> em PT/EN). `message` fica para a CLI e logs.
 */
export function validate(config, files, metas = []) {
  const issues = [];
  const push = (level, rule, t, message, params = {}) => issues.push({ level, rule, name: t?.name, file: t?.file, params: { name: t?.name, ...params }, message });
  const byName = new Map();
  for (const [file, json] of Object.entries(files)) for (const t of flatten(json, { file })) byName.set(`${file}::${t.name}`, t);

  // Base de valores: tokens com valor direto em primitivos e fundação. Serve para dizer, de um valor direto
  // na marca ou no tema, se ele já existe (use alias), se é uma cor da base com outra opacidade, ou se é novo.
  const base = { exact: new Map(), rgb: new Map(), colors: [] };
  for (const t of byName.values()) {
    const l = layerOf(config, t.file);
    if ((l !== 'primitives' && l !== 'foundation') || aliasTarget(t.value) || !isScalar(t.value)) continue;
    const c = t.type === 'color' ? parseAnyColor(String(t.value)) : null;
    const key = c ? colorKey(c) : scalarKey(t.value);
    if (!base.exact.has(key)) base.exact.set(key, t.name);
    if (c && !base.rgb.has(rgbKey(c))) base.rgb.set(rgbKey(c), { name: t.name, a: c.a });
    if (c) base.colors.push({ name: t.name, c });
  }
  // Cor quase igual na fundação (ΔE2000 < 2, mesmo limite do diagnóstico): ajuda a ver se o "valor novo" é só uma variação.
  // Branco e preto puros são decisões, não variações: não sugerir "quase igual a grey.50" para #FFFFFF.
  const pure = ({ r, g, b }) => [r, g, b].every((x) => x === 0) || [r, g, b].every((x) => x === 1);
  const near = (c) => {
    if (pure(c)) return null;
    let best = null;
    for (const b of base.colors) {
      if (Math.abs(b.c.a - c.a) > 0.01) continue;
      const de = deltaE2000(c, b.c);
      if (de < 2 && (!best || de < best.de)) best = { name: b.name, de };
    }
    return best;
  };
  const directValue = (t, rule) => {
    if (aliasTarget(t.value) || !isScalar(t.value)) return;
    const c = t.type === 'color' ? parseAnyColor(String(t.value)) : null;
    const value = c ? toHex(c) : String(t.value);
    const same = base.exact.get(c ? colorKey(c) : scalarKey(t.value));
    if (same) return push('error', `${rule}-existing`, t, `Valor direto ${value} igual a ${same}; use o alias {${same}}.`, { value, target: same });
    const tinted = c && base.rgb.get(rgbKey(c));
    if (tinted) {
      const pct = Math.round(c.a * 100);
      return push('warning', 'raw-opacity', t, `É ${tinted.name} a ${pct}%, em hex de 8 dígitos: o formato certo para opacidade na cor, sem mexer na opacidade da camada. Atenção: o Figma não faz alias com opacidade, então este valor não acompanha se ${tinted.name} mudar. No build sai com a opacidade (rgba na web, alpha no iOS, #AARRGGBB no Android).`, { value, target: tinted.name, pct });
    }
    const close = c && near(c);
    if (close) return push('error', `${rule}-near`, t, `Valor direto ${value} quase igual a ${close.name} (ΔE ${close.de.toFixed(1)}). Se é a mesma cor, use o alias {${close.name}}; se é nova, adicione-a à fundação.`, { value, target: close.name, de: close.de.toFixed(1) });
    push('error', `${rule}-new`, t, `Valor direto ${value} que não existe na fundação. Se é um valor novo, adicione-o à fundação e use alias.`, { value });
  };

  for (const t of byName.values()) {
    const layer = layerOf(config, t.file);
    for (const seg of t.path) if (!segmentOk(seg, config.naming)) push('error', 'naming', t, `Segmento "${seg}" fora do padrão ${config.naming?.case ?? 'kebab'}${config.naming?.privatePrefix ? ` (prefixo interno "${config.naming.privatePrefix}")` : ''}.`, { segment: seg, case: config.naming?.case ?? 'kebab' });
    if (!t.type) push('error', 'type', t, 'Token sem $type.');
    const target = aliasTarget(t.value);
    if (layer === 'semantic' || layer === 'foundation') {
      if (APPEARANCE.test(t.name)) push('warning', 'semantic-naming', t, 'Nome semântico descreve aparência; prefira função (ex.: action.primary).');
    }
    // Fundação e primitivos guardam valores; marca e tema só apontam para eles (alias).
    if (layer === 'brand') directValue(t, 'brand-raw');
    if (layer === 'semantic') directValue(t, 'semantic-raw');
    if (layer === 'components') {
      if (!target && t.type === 'color') push('error', 'component-hardcoded', t, 'Token de componente com cor fixa; use um token semântico.');
      if (target && /^(color\.(neutral|blue|violet|red|green|amber)|brand\.primary)\./.test(target)) push('warning', 'component-skips-semantic', t, `Componente referencia primitivo {${target}} direto; use a camada semântica.`, { target });
    }
    if (layer === 'primitives' && target) push('warning', 'primitive-alias', t, 'Primitivo não deveria referenciar outro token.');
  }

  // ---- Temas derivados ----
  const themes = normalizeThemes(config);
  const ids = themes.map((t) => t.id);
  const broken = new Set();
  for (const t of themes) {
    if (!isValidThemeId(t.id)) issues.push({ level: 'error', rule: 'theme-id', name: t.id, params: { id: t.id }, message: `Id de tema "${t.id}" fora do padrão kebab-case.` });
    if (ids.indexOf(t.id) !== ids.lastIndexOf(t.id)) issues.push({ level: 'error', rule: 'theme-duplicate', name: t.id, params: { id: t.id }, message: `Tema "${t.id}" declarado mais de uma vez.` });
    const { error } = themeChain(config, t.id);
    if (error?.code === 'THEME_PARENT_UNKNOWN') { broken.add(t.id); issues.push({ level: 'error', rule: 'theme-extends', name: t.id, params: { id: t.id, parent: error.parent }, message: `Tema "${t.id}" deriva de "${error.parent}", que não existe.` }); }
    if (error?.code === 'THEME_CYCLE') { broken.add(t.id); issues.push({ level: 'error', rule: 'theme-cycle', name: t.id, params: { at: error.at }, message: `Herança circular envolvendo "${error.at}".` }); }
  }
  // Repetição do pai: o subtema define um valor igual ao que já herda. No modelo do time, o subtema só repete o que
  // muda; o resto herda. Igual = mesmo valor escrito (mesmo alias ou mesmo literal) ou literal igual ao valor final do pai.
  // Arquivo de marca (sem modo): só é repetição se for igual em todos os modos. Ajuste de modo: modo a modo.
  const norm = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : JSON.stringify(v));
  const sameAs = (tok, p) => Boolean(p) && (norm(tok.value) === norm(p.value) || (!aliasTarget(tok.value) && norm(tok.value) === norm(p.resolved)));
  for (const t of themes) {
    if (!t.extends || broken.has(t.id)) continue;
    const parents = Object.fromEntries(config.themes.modes.map((m) => [m, resolveTheme(config, files, t.extends, m)]));
    const brandF = ownFiles(config, t.id)[0];
    for (const tok of flatten(files[brandF], { file: brandF })) {
      if (config.themes.modes.every((m) => sameAs(tok, parents[m].get(tok.name)))) {
        issues.push({ level: 'warning', rule: 'theme-same-as-parent', name: tok.name, file: brandF, params: { id: t.id, name: tok.name, parent: t.extends, value: String(tok.value) }, message: `"${t.id}" define ${tok.name} igual ao tema pai "${t.extends}"; remova para herdar.` });
      }
    }
    for (const m of config.themes.modes) {
      const f = brandModeFile(config, t.id, m);
      for (const tok of flatten(files[f], { file: f })) {
        if (sameAs(tok, parents[m].get(tok.name))) issues.push({ level: 'warning', rule: 'theme-same-as-parent', name: tok.name, file: f, params: { id: t.id, name: tok.name, parent: t.extends, value: String(tok.value), mode: m }, message: `"${t.id}" define ${tok.name} igual ao tema pai "${t.extends}" (${m}); remova para herdar.` });
      }
    }
  }
  for (const t of themes) {
    if (!t.extends || broken.has(t.id)) continue;
    config.themes.modes.forEach((mode, i) => {
      const parent = resolveTheme(config, files, t.extends, mode);
      // arquivo de marca (sem modo) checado uma vez; o de marca × modo, em cada modo
      const checks = [...(i === 0 ? [ownFiles(config, t.id)[0]] : []), brandModeFile(config, t.id, mode)];
      for (const f of checks) {
        for (const tok of flatten(files[f], { file: f })) {
          if (!parent.has(tok.name)) issues.push({ level: 'warning', rule: 'theme-orphan-override', name: tok.name, file: f, params: { id: t.id, name: tok.name, parent: t.extends, mode }, message: `"${t.id}" sobrescreve ${tok.name}, que não existe no tema pai "${t.extends}" (${mode}).` });
          if (parent.get(tok.name)?.file && layerOf(config, parent.get(tok.name).file) === 'components') issues.push({ level: 'warning', rule: 'theme-component-override', name: tok.name, file: f, params: { id: t.id, name: tok.name }, message: `"${t.id}" sobrescreve um token de componente; prefira sobrescrever o semântico.` });
        }
      }
    });
  }

  for (const { brand, mode } of allThemes(config)) {
    if (broken.has(brand)) continue;
    const map = resolveTheme(config, files, brand, mode);
    for (const t of map.values()) if (t.error) push('error', t.errorCode === 'ALIAS_CIRCULAR' ? 'alias-circular' : 'alias', t, `${t.error} (tema ${brand}/${mode})`, { ...t.errorParams, theme: `${brand}/${mode}` });
    for (const meta of metas) {
      for (const v of componentSpec(meta, map, config.prefix)) for (const s of v.states) for (const r of s.rows) {
        const where = `${meta.name} ${Object.values(v.combo).join(' ')} ${s.label} — ${brand}/${mode}`;
        if (r.missing) issues.push({ level: 'error', rule: 'component-token-missing', name: r.token, params: { name: r.token, where }, message: `Token ausente usado por ${where}.` });
        if (r.contrast && !r.contrast.pass) issues.push({ level: 'error', rule: 'contrast', name: r.token, params: { name: r.token, ratio: r.contrast.ratio, min: r.contrast.min, part: r.part, against: r.contrast.against, where }, message: `Contraste ${r.contrast.ratio}:1 < ${r.contrast.min}:1 (${r.part} × ${r.contrast.against}) em ${where}.` });
      }
    }
  }
  return issues;
}
