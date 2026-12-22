#!/usr/bin/env node
// CLI do DS Studio. Opera sobre um workspace (pasta com dsp.config.json).
//   ds-studio init <pasta> [--owner x] [--repo y] [--provider github|gitea|gitlab]
//   ds-studio build    [--workspace .] [--platforms web,ios,android]
//   ds-studio validate [--workspace .]
//   ds-studio docs     [--workspace .]
//   ds-studio dev      [--workspace <pasta>]   (só no repositório clonado do ds-studio)
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  if (i >= 0) return rest[i + 1];
  const eq = rest.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.split('=')[1] : fallback;
};
const positional = rest.filter((a, i) => !a.startsWith('--') && !rest[i - 1]?.startsWith('--'));
const ws = path.resolve(opt('workspace', process.env.DS_WORKSPACE || process.cwd()));
const fail = (e) => { console.error(`✗ ${e.message}`); process.exit(1); };

try {
  if (cmd === 'init') {
    const { initWorkspace } = await import('../packages/builder/init.mjs');
    const target = positional[0] ?? fail(new Error('Informe a pasta: ds-studio init ../meu-design-system'));
    const abs = await initWorkspace(target, { owner: opt('owner'), repo: opt('repo'), provider: opt('provider', 'github'), baseUrl: opt('url') });
    console.log(`✓ Design system criado em ${abs}\n\nPróximos passos:\n  cd ${path.relative(process.cwd(), abs) || '.'}\n  npm install\n  git init -b main && git add . && git commit -m "chore: init design system"\n\nNo ds-studio: npm run dev e escolha esta pasta em Workspace
  (ou: DS_WORKSPACE=${abs} npm run dev)`);
  } else if (cmd === 'build') {
    const { build } = await import('../packages/builder/build.mjs');
    const platforms = opt('platforms')?.split(',');
    await build({ root: ws, platforms });
  } else if (cmd === 'validate') {
    const { validateWorkspace } = await import('../packages/builder/validate.mjs');
    const issues = await validateWorkspace(ws);
    const errors = issues.filter((i) => i.level === 'error');
    for (const i of issues) console.log(`${i.level === 'error' ? '✗' : '!'} [${i.rule}] ${i.name ?? ''} — ${i.message}`);
    console.log(`\n${errors.length} erro(s), ${issues.length - errors.length} aviso(s).`);
    process.exit(errors.length ? 1 : 0);
  } else if (cmd === 'docs') {
    const { generateDocs } = await import('../packages/builder/docs.mjs');
    console.log((await generateDocs(ws)).map((f) => `✓ ${f}`).join('\n'));
  } else if (cmd === 'dev') {
    const tool = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const env = { ...process.env, ...(opt('workspace') ? { DS_WORKSPACE: ws } : {}) };
    spawn('npm', ['run', 'dev'], { cwd: tool, env, stdio: 'inherit' }).on('exit', (c) => process.exit(c ?? 0));
  } else {
    console.log('Uso: ds-studio <init|build|validate|docs|dev> [--workspace <pasta>]');
    process.exit(cmd ? 1 : 0);
  }
} catch (e) { fail(e); }
