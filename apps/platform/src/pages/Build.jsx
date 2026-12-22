import { useEffect, useMemo, useState } from 'react';
import { Play, Loader2, FileCode2, Globe, Smartphone, Bot, Terminal } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStudio } from '../lib/store.jsx';
import { Card, Button, Badge, Alert, Empty, Rich } from '../ui/index.jsx';
import ExportCard from './ExportCard.jsx';

const ICON = { web: Globe, ios: Smartphone, android: Bot };

export default function Build() {
  const { config, toast, bump, t, errText, ago, issueText } = useStudio();
  const [platforms, setPlatforms] = useState(config.platforms);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [file, setFile] = useState(null);
  const [content, setContent] = useState('');
  useEffect(() => { api('/api/build/manifest').then(setManifest); }, []);
  useEffect(() => { if (file) api(`/api/build/file?path=${encodeURIComponent(file)}`).then(setContent); }, [file, manifest]);

  const run = async (force = false) => {
    setRunning(true); setResult(null);
    try {
      const r = await api('/api/build', { method: 'POST', body: { platforms, force } });
      setResult(r); setManifest(r.manifest); toast(t('toast.buildDone'), t('toast.buildDone.d', { count: r.manifest.outputs.length, ms: r.manifest.durationMs }), 'success'); bump();
      setFile((f) => f ?? r.manifest.outputs.find((o) => o.path.endsWith('tokens.css'))?.path);
    } catch (e) { setResult({ error: errText(e), issues: e.data?.issues }); toast(t('fail.build'), errText(e), 'error'); }
    finally { setRunning(false); }
  };

  const tree = useMemo(() => {
    const g = {};
    for (const o of manifest?.outputs ?? []) { const top = o.path.split('/')[0]; (g[top] ??= []).push(o); }
    return g;
  }, [manifest]);

  return (
    <div className="page">
      <div className="page-header">
        <div><h1>{t('nav.build')}</h1><p>{t('bd.lead')}</p></div>
        <Button icon={running ? Loader2 : Play} disabled={running || !platforms.length} onClick={() => run()} className={running ? 'loading' : ''}>{t(running ? 'bd.running' : 'bd.run')}</Button>
      </div>

      <div className="grid grid-3">
        {Object.entries(config.platformsAvailable).map(([id, p]) => {
          const Icon = ICON[id]; const on = platforms.includes(id);
          return (
            <Card key={id} style={{ cursor: 'pointer', outline: on ? '2px solid var(--foreground)' : undefined, outlineOffset: 2 }} onClick={() => setPlatforms(on ? platforms.filter((x) => x !== id) : [...platforms, id])}>
              <div className="row between"><span className="row"><Icon size={18} /><b>{p.label}</b></span><input type="checkbox" className="checkbox" checked={on} readOnly aria-label={p.label} /></div>
              <ul className="small muted" style={{ margin: '8px 0 0', paddingLeft: 18 }}>{p.outputs.map((o) => <li key={o}>{o}</li>)}</ul>
            </Card>
          );
        })}
      </div>

      {result?.error && (
        <Alert tone="danger" title={result.error}>
          {result.issues?.filter((i) => i.level === 'error').slice(0, 6).map((i, k) => <div key={k}>• <Rich text={issueText(i)} /></div>)}
          <div style={{ marginTop: 8 }}><Button size="sm" variant="outline" onClick={() => run(true)}>{t('bd.force')}</Button></div>
        </Alert>
      )}

      <div className="grid" style={{ gridTemplateColumns: '360px minmax(0, 1fr)' }}>
        <Card title={t('bd.output')} description={manifest ? t('bd.output.d', { n: manifest.outputs.length, ago: ago(manifest.builtAt) }) : t('bd.output.none')} flush>
          {manifest ? (
            <div className="filetree" style={{ padding: '0 12px 12px', maxHeight: 520, overflow: 'auto' }}>
              {Object.entries(tree).map(([top, list]) => (
                <div key={top} className="stack" style={{ gap: 0, marginBottom: 8 }}>
                  <div className="small muted" style={{ padding: '4px 8px', textTransform: 'uppercase', letterSpacing: '.04em' }}>{top}</div>
                  {list.map((o) => <button key={o.path} aria-current={file === o.path} onClick={() => setFile(o.path)}><FileCode2 /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{o.path.split('/').slice(1).join('/')}</span><span className="muted small" style={{ marginLeft: 'auto' }}>{(o.bytes / 1024).toFixed(1)}k</span></button>)}
                </div>
              ))}
            </div>
          ) : <div style={{ padding: 24 }}><Empty icon={FileCode2} title={t('bd.empty')} /></div>}
        </Card>
        <div className="stack" style={{ gap: 16 }}>
          <Card title={file ?? t('bd.selectFile')} description={t('bd.file.d', { path: `${config.workspace?.name}/${config.paths?.dist ?? 'dist'}` })}>
            {file ? <pre className="code">{content}</pre> : <p className="muted small">{t('bd.pickLeft')}</p>}
          </Card>
          {result?.log && <Card title={<span className="row"><Terminal size={16} />Log</span>}><pre className="code">{result.log.join('\n')}</pre></Card>}
        </div>
      </div>

      <ExportCard />
    </div>
  );
}
