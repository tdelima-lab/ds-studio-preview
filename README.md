# DS Studio

**English** · [Português](README.pt-BR.md)

A **local** tool for designers to create, test and ship a design system, from Figma to the pull request, without needing a developer for every token.

![Overview: the flow from Figma to pull request and the health score of the design system](docs/images/overview.en.png)

> **Preview version (v0.1.3).** You can use DS Studio for free, with no time limit, for your own work or inside your company. It works end to end, and it has [known limits](#known-limits). Tell me what you think in the [issues](https://github.com/tdelima-lab/ds-studio-preview/issues).

## What it does

- **Syncs Figma Variables both ways**, through a local plugin that works on any Figma plan. Nothing is written until you review the diff, token by token.
- **Edits tokens in layers** (primitives → foundation → brand → semantic → components), in the W3C DTCG format, for several brands and modes, with derived themes that keep only what they change.
- **Checks what you do:** names, broken aliases, raw values and WCAG 2.2 AA contrast, in every theme.
- **Builds for web, iOS and Android** with Style Dictionary.
- **Opens the pull request** with the token diff, the suggested semver bump and the validation result.

**The tool is not the design system.** Your tokens and components live in their own repository, the *workspace*. DS Studio opens it, changes it on a branch and sends the PR there.

| Review what came from Figma | Every state of a component |
|---|---|
| ![Figma review: changed tokens with the repository value and the Figma value side by side](docs/images/figma-review.en.png) | ![Button states: default, hover, pressed, focus and disabled for each variant](docs/images/component-states.en.png) |

## Try it in 5 minutes

You need [Node.js](https://nodejs.org) 22.12 or newer and git. No Figma or GitHub account is needed for this part.

```bash
git clone https://github.com/tdelima-lab/ds-studio-preview.git
cd ds-studio-preview
npm install
npm run ds -- init ../my-design-system
npm run dev
```

1. Open http://localhost:5173, go to **Workspace** and open `my-design-system`. It comes with two brands, light and dark modes, a Button and an Input.
2. In **Tokens**, change the value of a semantic color.
3. In **Components**, see every state of the button with the new color and its contrast.
4. In **Build**, generate the files for web, iOS and Android.

## Connect Figma

You need the Figma desktop app.

1. In Figma: **Plugins → Development → Import plugin from manifest…** and pick `packages/figma-plugin/manifest.json`.
2. Run **DS Studio Sync** in your library file.
3. In DS Studio, open the **Figma** page, copy the pairing code and paste it into the plugin. You do this once per computer.
4. Click **Read Variables from Figma** and review the differences.

**Update Figma** writes to the open file. Try it on a copy first.

## Open pull requests

Put your design system folder in its own git repository, with at least one commit and a remote. Then, in **Settings**, choose the provider and paste an access token. The page says which permissions the token needs.

![Pull request page: work branch, changed tokens and governance result](docs/images/pull-request.en.png)

| Provider | Tested with |
|---|---|
| Bitbucket Cloud | A real repository |
| GitHub, Gitea / Forgejo | A simulated API |
| GitLab | Not tested yet |

## Privacy and security

- Everything runs on your computer. There is no DS Studio account or server.
- Access tokens stay in `.dsp/`, inside the tool's folder and out of git.
- The local server only answers the DS Studio page and the Figma plugin that has your pairing code. Other websites are refused.

## Known limits

- The Figma plugin syncs **Variables**. Text styles, effects and components are not synced.
- The code diagnostic reads CSS, SCSS and CSS blocks inside components. Styles written as JavaScript objects (`sx`, `styled({})`, as in MUI) are not read yet.
- The plugin is not in the Figma Community, so it is imported by hand.
- The interface is in English and Portuguese, but the template, the CLI messages and the generated docs are in Portuguese.
- Developed on macOS. Install, tests and build also run on Linux. Windows was not tested.
- There are no user profiles or permissions: who can merge is decided by your git provider.

## Command line

Same commands in the terminal and in CI. The workspace installs the tool as a dev dependency.

```bash
npx ds-studio validate --workspace ../my-design-system                       # names, aliases, layers, contrast
npx ds-studio build    --workspace ../my-design-system --platforms web,ios   # Style Dictionary → dist/
npx ds-studio docs     --workspace ../my-design-system                       # docs/tokens.md and docs/components/
```

## How it is organized

| Path | What it is |
|---|---|
| `apps/platform` | Interface (React + Vite) |
| `apps/server` | Local API: workspace, tokens, build, plugin bridge, git |
| `packages/core` | Aliases, themes, contrast, Figma ⇄ tokens, diff, validation |
| `packages/builder` | Style Dictionary, docs generator, `init` |
| `packages/figma-plugin` | The Figma plugin |
| `templates/design-system` | What `init` copies |

## Feedback

Open an [issue](https://github.com/tdelima-lab/ds-studio-preview/issues): what you tried, where you got stuck, what is missing. Code contributions are not accepted at this stage.

## License

DS Studio is **not open source**. This version is under the [PolyForm Internal Use License 1.0.0](LICENSE.md): you may use and change it for your own work or your company's internal operations, with no time limit, and you may not distribute it, changed or not. For any other use, get in touch through the [issues](https://github.com/tdelima-lab/ds-studio-preview/issues).

**What you create is yours.** Your tokens, themes and components are not covered by that license. The starter files that `init` copies are under the [MIT license](templates/LICENSE).

**This repository may be closed later.** Your copy and your design system stay with you, but your design system's `ds-studio` dependency points here, so installing it again and the validation in CI would stop working.
