// Cria um novo design system a partir do template (tokens, componentes, Storybook, docs e CI).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../templates/design-system');

export async function initWorkspace(target, { name, owner = '', repo, provider = 'github', baseUrl, toolRepo = 'tdelima-lab/ds-studio-preview' } = {}) {
  const abs = path.resolve(target);
  let existing = [];
  try { existing = (await fs.readdir(abs)).filter((f) => !f.startsWith('.git') && f !== '.DS_Store'); } catch {}
  if (existing.includes('dsp.config.json')) throw new Error(`${abs} já é um design system.`);
  if (existing.length) throw new Error(`${abs} não está vazia (${existing.slice(0, 5).join(', ')}…).`);
  await fs.mkdir(abs, { recursive: true });
  // filtro relativo ao template (o caminho absoluto pode conter node_modules quando instalado como dependência)
  await fs.cp(TEMPLATE, abs, { recursive: true, filter: (src) => !/^(node_modules|dist|storybook-static)([/\\]|$)/.test(path.relative(TEMPLATE, src)) });
  // npm não publica .gitignore; o template guarda como "gitignore"
  await fs.rename(path.join(abs, 'gitignore'), path.join(abs, '.gitignore')).catch(() => {});
  // CI do provedor escolhido: Bitbucket Pipelines no Bitbucket; .github/workflows no GitHub e no Gitea/Forgejo
  if (provider === 'bitbucket') await fs.rm(path.join(abs, '.github'), { recursive: true, force: true });
  else await fs.rm(path.join(abs, 'bitbucket-pipelines.yml'), { force: true });
  if (provider === 'gitlab') await fs.rm(path.join(abs, '.github'), { recursive: true, force: true });

  const slug = path.basename(abs);
  const vars = { name: name ?? (owner ? `@${owner}/${repo ?? slug}` : slug), repo: repo ?? slug, owner, toolRepo };
  // Placeholders {{name}} {{repo}} {{owner}} {{toolRepo}} — não toca em ${{ … }} do GitHub Actions
  for (const rel of ['README.md', 'package.json', 'docs/theming.md', '.github/workflows/design-system.yml']) {
    const f = path.join(abs, rel);
    try {
      const txt = await fs.readFile(f, 'utf8');
      await fs.writeFile(f, txt.replace(/(?<!\$)\{\{(name|repo|owner|toolRepo)\}\}/g, (_, k) => vars[k]));
    } catch {}
  }

  const cfgPath = path.join(abs, 'dsp.config.json');
  const cfg = JSON.parse(await fs.readFile(cfgPath, 'utf8'));
  const DEFAULT_URL = { github: 'https://github.com', bitbucket: 'https://bitbucket.org', gitea: 'https://gitea.com', gitlab: 'https://gitlab.com' };
  cfg.git = { ...cfg.git, provider, owner, repo: repo ?? slug, baseUrl: baseUrl ?? DEFAULT_URL[provider] ?? cfg.git.baseUrl };
  await fs.writeFile(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  return abs;
}
