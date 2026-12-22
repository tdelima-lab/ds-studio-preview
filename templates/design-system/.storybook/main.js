/** @type { import('@storybook/web-components-vite').StorybookConfig } */
export default {
  framework: { name: '@storybook/web-components-vite', options: {} },
  addons: ['@storybook/addon-docs'],
  stories: ['../stories/**/*.mdx', '../stories/**/*.stories.js'],
  core: { disableTelemetry: true },
};
