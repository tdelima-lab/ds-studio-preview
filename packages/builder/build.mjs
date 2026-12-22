// Build multi-plataforma com Style Dictionary.
// Cada tema = marca × modo. Gera web (CSS/SCSS/JS), iOS (Swift) e Android (XML + Compose).
// Uso: ds-studio build [--workspace <pasta>] [--platforms web,ios,android]
// Saída: <workspace>/<paths.dist> (padrão: dist/)
import StyleDictionary from 'style-dictionary';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, readTokenFiles, workspacePaths, assertWorkspace } from '../core/src/node.js';
import { themeFiles, allThemes } from '../core/src/index.js';

const pascal = (s) => s.replace(/(^|[-_ ])(\w)/g, (_, __, c) => c.toUpperCase());
const px = (v) => parseFloat(String(v));
const isDimension = (t) => (t.$type ?? t.type) === 'dimension';

// Transforms próprios: nossos dimensions são em px; os transforms nativos de iOS/Android assumem rem.
StyleDictionary.registerTransform({ name: 'ds/size/ios', type: 'value', filter: isDimension, transform: (t) => `CGFloat(${px(t.$value ?? t.value)})` });
StyleDictionary.registerTransform({ name: 'ds/size/android', type: 'value', filter: isDimension,
  transform: (t) => `${px(t.$value ?? t.value)}${/font-?size/i.test(t.name) ? 'sp' : 'dp'}` });
StyleDictionary.registerTransform({ name: 'ds/size/compose', type: 'value', filter: isDimension,
  transform: (t) => `${px(t.$value ?? t.value)}.${/font-?size/i.test(t.name) ? 'sp' : 'dp'}` });

// Nomes que não são identificadores válidos: tokens como "1" (spacing do MUI) ou "3,5rem" viram `export const 1`
// em JS e quebram o build. Troca caracteres inválidos por _ e prefixa quando começa com dígito.
// Não muda nomes que já eram válidos, então os outputs existentes continuam iguais.
const safeId = (name, lead) => { const n = String(name).replace(/[^A-Za-z0-9_$]/g, '_'); return /^[0-9]/.test(n) ? `${lead}${n}` : n; };
StyleDictionary.registerTransform({ name: 'ds/name/identifier', type: 'name', transform: (t) => safeId(t.name, '_') });
StyleDictionary.registerTransform({ name: 'ds/name/android', type: 'name', transform: (t) => safeId(t.name, 'n').replace(/\$/g, '_') });
StyleDictionary.registerTransformGroup({ name: 'ds/js', transforms: ['attribute/cti', 'name/pascal', 'size/rem', 'color/hex', 'ds/name/identifier'] });

StyleDictionary.registerTransformGroup({ name: 'ds/ios', transforms: ['attribute/cti', 'name/camel', 'color/UIColorSwift', 'content/swift/literal', 'ds/size/ios', 'ds/name/identifier'] });
StyleDictionary.registerTransformGroup({ name: 'ds/android', transforms: ['attribute/cti', 'name/snake', 'color/hex8android', 'ds/size/android', 'ds/name/android'] });
StyleDictionary.registerTransformGroup({ name: 'ds/compose', transforms: ['attribute/cti', 'name/camel', 'color/composeColor', 'ds/size/compose', 'ds/name/identifier'] });

export const PLATFORMS = {
  web: { label: 'Web', outputs: ['CSS custom properties', 'SCSS', 'JS/ESM + d.ts'] },
  ios: { label: 'iOS', outputs: ['Swift enum'] },
  android: { label: 'Android', outputs: ['XML resources (values / values-night)', 'Jetpack Compose object'] },
};

function platformConfig(platform, { brand, mode, prefix, dist }) {
  const id = `${brand}-${mode}`;
  const Name = `${pascal(brand)}${pascal(mode)}`;
  const filterNoPrimitives = (t) => !t.filePath.includes('/primitives/');
  if (platform === 'web') return {
    css: { transformGroup: 'css', prefix, buildPath: `${dist}/web/css/`,
      files: [{ destination: `${id}.css`, format: 'css/variables',
        options: { selector: `[data-brand="${brand}"][data-mode="${mode}"]`, outputReferences: true } }] },
    scss: { transformGroup: 'scss', prefix, buildPath: `${dist}/web/scss/`,
      files: [{ destination: `_${id}.scss`, format: 'scss/variables', filter: filterNoPrimitives }] },
    js: { transformGroup: 'ds/js', buildPath: `${dist}/web/js/`,
      files: [{ destination: `${id}.js`, format: 'javascript/es6', filter: filterNoPrimitives },
              { destination: `${id}.d.ts`, format: 'typescript/es6-declarations', filter: filterNoPrimitives }] },
  };
  if (platform === 'ios') return {
    ios: { transformGroup: 'ds/ios', buildPath: `${dist}/ios/`,
      files: [{ destination: `DS${Name}Tokens.swift`, format: 'ios-swift/enum.swift', filter: filterNoPrimitives,
        options: { className: `DS${Name}Tokens`, import: ['UIKit'] } }] },
  };
  if (platform === 'android') return {
    android: { transformGroup: 'ds/android', buildPath: `${dist}/android/${brand}/res/${mode === 'dark' ? 'values-night' : 'values'}/`,
      files: [{ destination: 'ds_colors.xml', format: 'android/resources', filter: (t) => filterNoPrimitives(t) && (t.$type ?? t.type) === 'color', options: { resourceType: 'color' } },
              { destination: 'ds_dimens.xml', format: 'android/resources', filter: (t) => filterNoPrimitives(t) && (t.$type ?? t.type) === 'dimension', options: { resourceType: 'dimen' } }] },
    compose: { transformGroup: 'ds/compose', buildPath: `${dist}/android/${brand}/compose/`,
      files: [{ destination: `DS${Name}Tokens.kt`, format: 'compose/object', filter: (t) => filterNoPrimitives(t) && ['color', 'dimension'].includes(t.$type ?? t.type),
        options: { className: `DS${Name}Tokens`, packageName: `com.ds.tokens.${brand}` } }] },
  };
  throw new Error(`Plataforma desconhecida: ${platform}`);
}

export async function build({ root = process.cwd(), platforms, log = console.log } = {}) {
  root = await assertWorkspace(root);
  const config = await loadConfig(root);
  platforms ??= config.platforms;
  const dist = path.join(root, workspacePaths(config).dist);
  await fs.rm(dist, { recursive: true, force: true });
  const files = await readTokenFiles(root, config.tokensDir);
  const started = Date.now();
  const themes = allThemes(config);
  const warnings = [];

  for (const { brand, mode } of themes) {
    const source = themeFiles(config, Object.keys(files), brand, mode).map((f) => path.join(root, f));
    const merged = {};
    for (const p of platforms) Object.assign(merged, platformConfig(p, { brand, mode, prefix: config.prefix, dist }));
    const sd = new StyleDictionary({
      source,
      platforms: merged,
      log: { verbosity: 'silent', warnings: 'disabled', errors: { brokenReferences: 'throw' } },
    });
    await sd.buildAllPlatforms();
    log(`✓ ${brand} × ${mode} → ${platforms.join(', ')}`);
  }

  // Bundle web: um único tokens.css com todos os temas; o tema default também em :root
  if (platforms.includes('web')) {
    const def = config.themes.default;
    let bundle = `/* Gerado por DS Studio (Style Dictionary) — não editar. */\n`;
    for (const { brand, mode, id } of themes) {
      let css = await fs.readFile(path.join(dist, 'web/css', `${id}.css`), 'utf8');
      css = css.replace(/^\/\*\*[\s\S]*?\*\/\n*/, '');
      if (brand === def.brand && mode === def.mode) css = css.replace(/^\[data-brand[^\{]+\{/, (m) => `:root, ${m}`);
      bundle += `\n${css}`;
    }
    await fs.writeFile(path.join(dist, 'web/tokens.css'), bundle);
  }

  const outputs = [];
  const walk = async (d) => { for (const e of await fs.readdir(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) await walk(p); else outputs.push({ path: path.relative(dist, p).split(path.sep).join('/'), bytes: (await fs.stat(p)).size }); } };
  await walk(dist);
  const manifest = { builtAt: new Date().toISOString(), durationMs: Date.now() - started, platforms, themes: themes.map((t) => t.id), outputs, warnings };
  await fs.writeFile(path.join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2));
  log(`✓ ${outputs.length} arquivos em ${manifest.durationMs}ms`);
  return manifest;
}
