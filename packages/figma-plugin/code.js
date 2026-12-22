// DS Studio Sync — thread principal (acesso à Plugin API).
// Sem fetch aqui: a UI (ui.html) fala com o servidor local; este arquivo só lê/escreve Variables.
figma.showUI(__html__, { width: 360, height: 640, themeColors: true });

// Namespace dos dados compartilhados nas Variables. O Figma exige pelo menos 3 caracteres:
// com 'ds', getSharedPluginData lança erro e a leitura inteira falha.
const NS = 'dsstudio';
const readTokenType = (v) => { try { return v.getSharedPluginData(NS, 'tokenType') || undefined; } catch { return undefined; } };

async function exportVariables() {
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const out = [];
  for (const col of collections) {
    const modeName = Object.fromEntries(col.modes.map((m) => [m.modeId, m.name]));
    const variables = [];
    for (const id of col.variableIds) {
      const v = await figma.variables.getVariableByIdAsync(id);
      if (!v) continue;
      const valuesByMode = {};
      for (const [modeId, val] of Object.entries(v.valuesByMode)) {
        if (val && typeof val === 'object' && val.type === 'VARIABLE_ALIAS') {
          const target = await figma.variables.getVariableByIdAsync(val.id);
          valuesByMode[modeName[modeId]] = { alias: target ? target.name : val.id };
        } else {
          valuesByMode[modeName[modeId]] = { value: val };
        }
      }
      variables.push({
        name: v.name,
        type: v.resolvedType,
        tokenType: readTokenType(v),
        description: v.description || '',
        scopes: v.scopes,
        valuesByMode,
      });
    }
    out.push({ name: col.name, modes: col.modes.map((m) => m.name), variables });
  }
  return { version: 1, source: 'figma', fileName: figma.root.name, exportedAt: new Date().toISOString(), collections: out };
}

async function importVariables(payload, { removeMissing = false } = {}) {
  const report = { created: 0, updated: 0, removed: 0, modesAdded: 0, errors: [] };
  const existingCols = await figma.variables.getLocalVariableCollectionsAsync();
  const byName = new Map(); // nome da variable -> Variable (todas as coleções locais)
  for (const c of existingCols) for (const id of c.variableIds) { const v = await figma.variables.getVariableByIdAsync(id); if (v) byName.set(v.name, v); }

  const plan = [];
  // 1ª passada: coleções, modos e variables (sem valores) — aliases precisam dos alvos existindo.
  for (const col of payload.collections) {
    let collection = existingCols.find((c) => c.name === col.name);
    const isNew = !collection;
    if (isNew) collection = figma.variables.createVariableCollection(col.name);
    const modeIds = {};
    col.modes.forEach((name, i) => {
      let mode = collection.modes.find((m) => m.name === name);
      if (!mode && isNew && i === 0) { collection.renameMode(collection.modes[0].modeId, name); mode = collection.modes[0]; }
      if (!mode) {
        try { const id = collection.addMode(name); mode = { modeId: id, name }; report.modesAdded++; }
        catch (e) { report.errors.push(`Modo "${name}" em "${col.name}": ${e.message} (limite de modos do plano?)`); }
      }
      if (mode) modeIds[name] = mode.modeId;
    });
    const keep = new Set();
    for (const spec of col.variables) {
      let v = byName.get(spec.name);
      if (v && v.variableCollectionId !== collection.id) { report.errors.push(`"${spec.name}" já existe em outra coleção — ignorada.`); continue; }
      if (v && v.resolvedType !== spec.type) { v.remove(); v = null; }
      if (!v) { v = figma.variables.createVariable(spec.name, collection, spec.type); byName.set(spec.name, v); report.created++; }
      else report.updated++;
      if (spec.description != null) v.description = spec.description;
      if (spec.scopes) try { v.scopes = spec.scopes; } catch (e) {}
      if (spec.codeSyntax) for (const [platform, code] of Object.entries(spec.codeSyntax)) try { v.setVariableCodeSyntax(platform, code); } catch (e) {}
      if (spec.tokenType) v.setSharedPluginData(NS, 'tokenType', spec.tokenType);
      keep.add(v.id);
      plan.push({ v, spec, modeIds });
    }
    if (removeMissing) for (const id of collection.variableIds) if (!keep.has(id)) { const v = await figma.variables.getVariableByIdAsync(id); if (v) { v.remove(); report.removed++; } }
  }
  // 2ª passada: valores por modo.
  for (const { v, spec, modeIds } of plan) {
    for (const [modeName, val] of Object.entries(spec.valuesByMode)) {
      const modeId = modeIds[modeName];
      if (!modeId) continue;
      try {
        if (val.alias) {
          const target = byName.get(val.alias);
          if (!target) { report.errors.push(`Alias quebrado: ${spec.name} → ${val.alias}`); continue; }
          v.setValueForMode(modeId, figma.variables.createVariableAlias(target));
        } else v.setValueForMode(modeId, val.value);
      } catch (e) { report.errors.push(`${spec.name} [${modeName}]: ${e.message}`); }
    }
  }
  return report;
}

// Sem "currentuser" em permissions (manifesto importado antes dela), ler figma.currentUser lança erro:
// o nome é só informativo e não pode derrubar o resto.
const userName = () => { try { return figma.currentUser ? figma.currentUser.name : undefined; } catch (e) { return undefined; } };

figma.ui.onmessage = async (msg) => {
  try {
    // idioma escolhido no plugin fica salvo por usuário (clientStorage); a UI recebe junto com o info
    if (msg.type === 'lang') await figma.clientStorage.setAsync('lang', msg.lang);
    // código de pareamento com o servidor local: também por usuário, digitado uma vez
    if (msg.type === 'pairing') await figma.clientStorage.setAsync('pairing', msg.pairing);
    // Preferências salvas vão sozinhas e primeiro: a conexão com o servidor não pode depender dos dados do arquivo.
    if (msg.type === 'prefs') figma.ui.postMessage({ type: 'prefs', lang: await figma.clientStorage.getAsync('lang'), pairing: await figma.clientStorage.getAsync('pairing') });
    if (msg.type === 'info') {
      const cols = await figma.variables.getLocalVariableCollectionsAsync();
      figma.ui.postMessage({ type: 'info', fileName: figma.root.name, user: userName(), collections: cols.map((c) => c.name) });
    }
    if (msg.type === 'export') figma.ui.postMessage({ type: 'exported', id: msg.id, payload: await exportVariables() });
    if (msg.type === 'import') {
      const report = await importVariables(msg.payload, msg.options);
      const en = msg.options && msg.options.lang === 'en';
      const errs = report.errors.length ? (en ? `, ${report.errors.length} error(s)` : `, ${report.errors.length} erro(s)`) : '';
      figma.notify(en ? `DS Studio: ${report.created} created, ${report.updated} updated${errs}` : `DS Studio: ${report.created} criadas, ${report.updated} atualizadas${errs}`);
      figma.ui.postMessage({ type: 'imported', id: msg.id, report });
    }
  } catch (e) {
    figma.ui.postMessage({ type: 'error', id: msg.id, message: e.message });
  }
};
