// Validação de governança de um workspace (design system).
import { loadConfig, readTokenFiles, readMetas, assertWorkspace } from '../core/src/node.js';
import { validate } from '../core/src/index.js';

export async function validateWorkspace(root = process.cwd()) {
  root = await assertWorkspace(root);
  const config = await loadConfig(root);
  return validate(config, await readTokenFiles(root, config.tokensDir), await readMetas(root, config));
}
