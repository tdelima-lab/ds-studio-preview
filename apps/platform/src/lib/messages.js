// Catálogo de textos da plataforma em pt-BR e en.
// REGRA: toda chave nasce com os dois idiomas — cada entrada é [pt-BR, en].
// Os arquivos em src/i18n/ são separados por área; o teste apps/platform/test/i18n.test.js
// falha se faltar um idioma, se o código usar uma chave inexistente ou se houver texto fixo fora do catálogo.
import feedback from '../i18n/feedback.js';
import ui from '../i18n/ui.js';
import pages from '../i18n/pages.js';
import server from '../i18n/server.js';
import diagnostics from '../i18n/diagnostics.js';

export const LANGS = [
  { value: 'pt-BR', label: 'PT' },
  { value: 'en', label: 'EN' },
];

export const catalog = { ...feedback, ...ui, ...pages, ...server, ...diagnostics };

export const messages = {
  'pt-BR': Object.fromEntries(Object.entries(catalog).map(([k, v]) => [k, v[0]])),
  en: Object.fromEntries(Object.entries(catalog).map(([k, v]) => [k, v[1]])),
};

export function format(str, params = {}) {
  return String(str).replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? `{${k}}`));
}
