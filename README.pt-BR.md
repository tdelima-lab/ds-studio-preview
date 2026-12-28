# DS Studio

[English](README.md) · **Português**

Ferramenta **local** para o designer criar, testar e entregar o design system, do Figma ao pull request, sem depender de um dev para cada token.

![Visão geral: o fluxo do Figma ao pull request e a nota de saúde do design system](docs/images/overview.pt.png)

> **Versão de prévia (v0.1.3).** Você pode usar o DS Studio de graça e sem prazo, no seu trabalho ou dentro da sua empresa. Funciona de ponta a ponta e tem [limites conhecidos](#limites-conhecidos). Conte o que achou nas [issues](https://github.com/tdelima-lab/ds-studio-preview/issues).

## O que faz

- **Sincroniza as Variables do Figma nos dois sentidos**, por um plugin local que funciona em qualquer plano. Nada é gravado antes de você revisar as diferenças, token a token.
- **Edita tokens em camadas** (primitivos → fundação → marca → semânticos → componentes), no formato W3C DTCG, para várias marcas e modos, com temas derivados que guardam só o que mudam.
- **Confere o que você faz:** nomes, alias quebrado, valor fixo e contraste WCAG 2.2 AA, em todos os temas.
- **Gera para web, iOS e Android** com o Style Dictionary.
- **Abre o pull request** com o diff dos tokens, a versão semver sugerida e o resultado da validação.

**A ferramenta não é o design system.** Seus tokens e componentes ficam num repositório próprio, o *workspace*. O DS Studio abre esse repositório, altera numa branch e manda o PR para lá.

| Revisar o que veio do Figma | Todos os estados de um componente |
|---|---|
| ![Revisão do Figma: tokens alterados, com o valor do repositório e o do Figma lado a lado](docs/images/figma-review.pt.png) | ![Estados do botão: repouso, hover, pressionado, foco e desabilitado em cada variante](docs/images/component-states.pt.png) |

## Teste em 5 minutos

Você precisa do [Node.js](https://nodejs.org) 22.12 ou mais novo e do git. Nesta parte não precisa de conta no Figma nem no GitHub.

```bash
git clone https://github.com/tdelima-lab/ds-studio-preview.git
cd ds-studio-preview
npm install
npm run ds -- init ../meu-design-system
npm run dev
```

1. Abra http://localhost:5173, vá em **Workspace** e abra o `meu-design-system`. Ele vem com duas marcas, modos claro e escuro, um Button e um Input.
2. Em **Tokens**, mude o valor de uma cor semântica.
3. Em **Componentes**, veja todos os estados do botão com a cor nova e o contraste.
4. Em **Build**, gere os arquivos para web, iOS e Android.

## Conectar o Figma

Você precisa do aplicativo do Figma para desktop.

1. No Figma: **Plugins → Development → Import plugin from manifest…** e escolha `packages/figma-plugin/manifest.json`.
2. Rode o **DS Studio Sync** no arquivo da sua biblioteca.
3. No DS Studio, abra a página **Figma**, copie o código de pareamento e cole no plugin. É uma vez por computador.
4. Clique em **Ler Variables do Figma** e revise as diferenças.

**Atualizar Figma** grava no arquivo aberto. Teste primeiro numa cópia.

## Abrir pull requests

Deixe a pasta do design system num repositório git próprio, com pelo menos um commit e um remote. Depois, em **Configurações**, escolha o provedor e cole um token de acesso. A página diz quais permissões ele precisa.

![Página Pull request: branch de trabalho, tokens alterados e resultado da governança](docs/images/pull-request.pt.png)

| Provedor | Testado com |
|---|---|
| Bitbucket Cloud | Repositório real |
| GitHub, Gitea / Forgejo | API simulada |
| GitLab | Ainda não testado |

## Privacidade e segurança

- Tudo roda no seu computador. Não existe conta nem servidor do DS Studio.
- Os tokens de acesso ficam em `.dsp/`, na pasta da ferramenta e fora do git.
- O servidor local só atende a página do DS Studio e o plugin do Figma que tem o seu código de pareamento. Outros sites são recusados.

## Limites conhecidos

- O plugin do Figma sincroniza **Variables**. Estilos de texto, efeitos e componentes ficam de fora.
- O diagnóstico de código lê CSS, SCSS e blocos de CSS dentro dos componentes. Estilos escritos como objetos JavaScript (`sx`, `styled({})`, como no MUI) ainda não são lidos.
- O plugin não está na Figma Community, por isso é importado à mão.
- A interface está em português e inglês, mas o template, as mensagens da linha de comando e a documentação gerada estão só em português.
- Desenvolvido no macOS. Instalação, testes e build também rodam no Linux. Não foi testado no Windows.
- Não há perfis nem permissões de usuário: quem pode fazer merge é decidido no seu provedor git.

## Linha de comando

Os mesmos comandos no terminal e no CI. O workspace instala a ferramenta como dependência de desenvolvimento.

```bash
npx ds-studio validate --workspace ../meu-design-system                       # nomes, aliases, camadas, contraste
npx ds-studio build    --workspace ../meu-design-system --platforms web,ios   # Style Dictionary → dist/
npx ds-studio docs     --workspace ../meu-design-system                       # docs/tokens.md e docs/components/
```

## Como está organizado

| Caminho | O que é |
|---|---|
| `apps/platform` | Interface (React + Vite) |
| `apps/server` | API local: workspace, tokens, build, ponte do plugin, git |
| `packages/core` | Aliases, temas, contraste, Figma ⇄ tokens, diff, validação |
| `packages/builder` | Style Dictionary, gerador de docs, `init` |
| `packages/figma-plugin` | O plugin do Figma |
| `templates/design-system` | O que o `init` copia |

## Retorno

Abra uma [issue](https://github.com/tdelima-lab/ds-studio-preview/issues): o que você tentou, onde travou, o que falta. Nesta fase não aceito contribuições de código.

## Licença

O DS Studio **não é open source**. Esta versão usa a [PolyForm Internal Use License 1.0.0](LICENSE.md) (em inglês, que é o texto que vale): você pode usar e alterar no seu trabalho ou nas operações internas da sua empresa, sem prazo, e não pode distribuir, alterado ou não. Para outros usos, fale comigo pelas [issues](https://github.com/tdelima-lab/ds-studio-preview/issues).

**O que você cria é seu.** Seus tokens, temas e componentes não são cobertos por essa licença. Os arquivos iniciais que o `init` copia estão sob a [licença MIT](templates/LICENSE).

**Este repositório pode ser fechado depois.** A sua cópia e o seu design system continuam com você, mas a dependência `ds-studio` do design system aponta para cá: instalar de novo e a validação no CI deixariam de funcionar.
