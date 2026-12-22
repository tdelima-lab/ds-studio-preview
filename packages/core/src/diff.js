import { flatten } from './tokens.js';
import { layerOf } from './themes.js';

/** Diff token a token entre dois conjuntos de arquivos. */
export function diffTokenFiles(before, after, config) {
  const changes = [];
  const files = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const file of files) {
    const a = new Map(flatten(before?.[file], { file }).map((t) => [t.name, t]));
    const b = new Map(flatten(after?.[file], { file }).map((t) => [t.name, t]));
    const layer = config ? layerOf(config, file) : undefined;
    for (const [name, t] of b) {
      if (!a.has(name)) changes.push({ file, layer, name, kind: 'added', after: t.value });
      else if (JSON.stringify(a.get(name).value) !== JSON.stringify(t.value) || a.get(name).type !== t.type)
        changes.push({ file, layer, name, kind: 'changed', before: a.get(name).value, after: t.value });
    }
    for (const [name, t] of a) if (!b.has(name)) changes.push({ file, layer, name, kind: 'removed', before: t.value });
  }
  return changes;
}

/**
 * Sugestão de versão (semver) seguindo a governança do DS:
 *  - remoção/renomeação de qualquer token, ou mudança de valor semântico  → major
 *  - adição de tokens → minor
 *  - mudança de valor em primitivos/componentes/marca → patch
 */
export function suggestBump(changes) {
  const reasons = [];
  let bump = 'none';
  const rank = { none: 0, patch: 1, minor: 2, major: 3 };
  const up = (b, why) => { reasons.push({ bump: b, why }); if (rank[b] > rank[bump]) bump = b; };
  for (const c of changes) {
    if (c.kind === 'removed') up('major', `Removido ${c.name}`);
    else if (c.kind === 'changed' && (c.layer === 'semantic' || c.layer === 'foundation')) up('major', `Semântico alterado ${c.name}`);
    else if (c.kind === 'added') up('minor', `Novo ${c.name}`);
    else if (c.kind === 'changed') up('patch', `Ajuste ${c.name}`);
  }
  return { bump, reasons };
}

/** Mensagem de commit no padrão Conventional Commits. */
// Arquivos governados que não são tokens: cada grupo tem o seu tipo de commit (Conventional Commits).
const FILE_GROUPS = [
  { id: 'config', test: (f) => f === 'dsp.config.json', type: 'chore', scope: 'config', subject: 'atualiza a configuração do design system' },
  { id: 'diagnostics', test: (f) => f.startsWith('diagnostics/'), type: 'docs', scope: 'diagnostics', subject: 'adiciona relatório de diagnóstico' },
  { id: 'components', test: (f) => f.startsWith('components/') || f.startsWith('packages/components/'), type: 'feat', scope: 'components', subject: 'atualiza componentes' },
  { id: 'stories', test: (f) => f.startsWith('stories/'), type: 'docs', scope: 'stories', subject: 'atualiza stories' },
  { id: 'docs', test: (f) => f.startsWith('docs/'), type: 'docs', scope: null, subject: 'atualiza documentação' },
];
const groupOf = (f) => FILE_GROUPS.find((g) => g.test(f)) ?? { id: 'other', type: 'chore', scope: null, subject: 'atualiza arquivos do design system' };

/**
 * Mensagem de commit a partir do diff semântico dos tokens e dos outros arquivos governados alterados.
 * `files`: caminhos alterados fora de tokens/ (dsp.config.json, diagnostics/, docs/…).
 */
export function commitMessage(changes, { scope = 'tokens', files = [] } = {}) {
  const others = files.filter((f) => !f.startsWith(`${scope}/`));
  // docs/ é regerado junto com os tokens: sozinho não muda o tipo do commit
  const fileList = (list) => list.slice(0, 40).map((f) => `- ${f}`).concat(list.length > 40 ? [`- … e mais ${list.length - 40}`] : []);
  if (!changes.length) {
    if (!others.length) return `chore(${scope}): sem alterações`;
    const groups = [...new Map(others.map((f) => [groupOf(f).id, groupOf(f)])).values()];
    const head = groups.length === 1
      ? `${groups[0].type}${groups[0].scope ? `(${groups[0].scope})` : ''}: ${groups[0].subject}`
      : `chore: atualiza ${groups.map((g) => g.scope ?? g.id).join(', ')}`;
    return `${head}\n\n${fileList(others).join('\n')}`;
  }
  const { bump } = suggestBump(changes);
  const type = bump === 'minor' ? 'feat' : bump === 'major' ? 'feat' : 'fix';
  const comps = [...new Set(changes.filter((c) => c.layer === 'components').map((c) => c.name.split('.')[0]))];
  const layers = [...new Set(changes.map((c) => c.layer))];
  const subject = comps.length ? `ajusta ${comps.join(', ')}` : `atualiza camada ${layers.join(', ')}`;
  const count = (k) => changes.filter((c) => c.kind === k).length;
  const body = [
    `${count('added')} adicionados, ${count('changed')} alterados, ${count('removed')} removidos.`,
    '',
    ...changes.slice(0, 40).map((c) => `- ${c.kind === 'added' ? '+' : c.kind === 'removed' ? '-' : '~'} ${c.name}${c.kind === 'changed' ? `: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}` : ''} (${c.file})`),
    changes.length > 40 ? `- … e mais ${changes.length - 40}` : '',
    others.filter((f) => !f.startsWith('docs/')).length ? `\nTambém neste commit:\n${fileList(others.filter((f) => !f.startsWith('docs/'))).join('\n')}` : '',
    bump === 'major' ? '\nBREAKING CHANGE: tokens semânticos alterados ou removidos.' : '',
  ].filter((l) => l !== '');
  return `${type}(${scope})${bump === 'major' ? '!' : ''}: ${subject}\n\n${body.join('\n')}`;
}
