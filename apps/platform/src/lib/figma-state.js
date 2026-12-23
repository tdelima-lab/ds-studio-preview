// Estado da etapa Figma na Visão geral. Uma leitura guardada só pede atenção se traz algo para decidir:
// token diferente ou coleção sem mapeamento. Leitura igual ao repositório conta como em dia.
export function figmaStep(figma) {
  const changes = figma?.pending?.diff?.length ?? 0;
  const unmapped = figma?.pending?.unmapped?.length ?? 0;
  return { changes, unmapped, state: changes || unmapped ? 'warn' : figma?.connected ? 'done' : '' };
}
