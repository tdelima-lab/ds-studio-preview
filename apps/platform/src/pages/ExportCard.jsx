import { useEffect, useState } from 'react';
import { Download, FileJson, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Tabs, Badge, Select, Rich } from '../ui/index.jsx';
import { brandIds } from '../lib/themes.js';

const FORMATS = [
  { value: 'dtcg', label: 'ex.dtcg', short: 'ex.dtcg', hint: 'ex.dtcg.hint' },
  { value: 'legacy', label: 'ex.legacy', short: 'ex.legacy.short', hint: 'ex.legacy.hint' },
];

// Exemplo de um token, para entender o formato antes da prévia completa: muda com o formato (DTCG/legado)
// e com o escopo (origem mantém o alias; resolvido traz o valor final).
function formatExample(format, scope, desc) {
  const value = scope === 'source' ? '{color.blue.600}' : '#2563eb';
  const token = format === 'dtcg'
    ? { color: { $type: 'color', action: { primary: { $value: value, $description: desc } } } }
    : { color: { action: { primary: { value, type: 'color', comment: desc } } } };
  return JSON.stringify(token, null, 2);
}

/** Exportar os tokens em W3C DTCG ou no formato legado do Style Dictionary, com preview lado a lado. */
export default function ExportCard() {
  const { config, version, t } = useStudio();
  const [format, setFormat] = useState('dtcg');
  const [scope, setScope] = useState('source');
  const [output, setOutput] = useState('zip');
  const [theme, setTheme] = useState('');
  const [preview, setPreview] = useState(null);
  const themeIds = brandIds(config).flatMap((b) => config.themes.modes.map((m) => `${b}-${m}`));
  const query = new URLSearchParams({ format, scope, ...(scope === 'resolved' && theme ? { themes: theme } : {}) }).toString();

  useEffect(() => { api(`/api/export/preview?${query}`).then(setPreview).catch(() => setPreview(null)); }, [query, version]);

  const pane = (id, label, code) => (
    <button type="button" className="export-pane" aria-pressed={format === id} onClick={() => setFormat(id)}>
      <div className="row between"><strong className="small">{label}</strong>{format === id ? <Badge tone="info">{t('ex.selected')}</Badge> : <span className="small muted">{t('ex.clickToUse')}</span>}</div>
      <pre className="code">{code}</pre>
    </button>
  );

  return (
    <Card title={<span className="row" style={{ gap: 8 }}><FileJson size={18} />{t('ex.title')}</span>}
      description={t('ex.d')}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="export-controls">
          <div className="field"><span className="label">{t('ex.format')}</span><Tabs value={format} onChange={setFormat} items={FORMATS.map((f) => ({ value: f.value, label: t(f.short) }))} /></div>
          <div className="field"><span className="label">{t('ex.scope')}</span><Tabs value={scope} onChange={setScope} items={[{ value: 'source', label: t('ex.scope.source') }, { value: 'resolved', label: t('ex.scope.resolved') }]} /></div>
          {scope === 'resolved' && <div className="field"><span className="label">{t('ex.themes')}</span><Select className="input-sm" value={theme} onChange={setTheme} options={[{ value: '', label: t('ex.themes.all', { n: themeIds.length }) }, ...themeIds.map((id) => ({ value: id, label: id }))]} /></div>}
          <div className="field"><span className="label">{t('ex.output')}</span><Tabs value={output} onChange={setOutput} items={[{ value: 'zip', label: '.zip' }, { value: 'json', label: t('ex.output.json') }]} /></div>
        </div>
        <figure className="export-example">
          <figcaption className="small muted"><Rich text={t('ex.example', { format: t(FORMATS.find((f) => f.value === format).short), scope: t(scope === 'source' ? 'ex.scope.source' : 'ex.scope.resolved').toLowerCase() })} /></figcaption>
          <pre className="code">{formatExample(format, scope, t('ex.example.desc'))}</pre>
        </figure>
        <p className="small muted">
          {t(scope === 'source' ? 'ex.scope.source.d' : 'ex.scope.resolved.d')}
          {' '}{t(FORMATS.find((f) => f.value === format).hint)}
        </p>

        {preview && <>
          <div className="row between small"><span className="muted">{t('ex.sameSnippet')} · <code>{preview.label}</code></span><span className="muted">{t('ex.size', { n: preview.files.length, kb: (preview.bytes / 1024).toFixed(1) })}</span></div>
          <div className="export-preview">
            {pane('dtcg', t('ex.dtcg'), preview.dtcg)}
            {pane('legacy', t('ex.legacy'), preview.legacy)}
          </div>
        </>}

        <div className="export-warning"><AlertTriangle size={16} /><span><Rich text={t('ex.warning')} /></span></div>

        <div className="row">
          <a className="btn btn-primary" href={`/api/export/download?${query}&output=${output}`} download><Download size={16} />{t('ex.download', { ext: output === 'zip' ? '.zip' : 'JSON' })}</a>
          <span className="small muted">{t(FORMATS.find((f) => f.value === format).label)} · {scope === 'source' ? t('ex.scope.source').toLowerCase() : theme || t('ex.allThemes')}</span>
        </div>
      </div>
    </Card>
  );
}
