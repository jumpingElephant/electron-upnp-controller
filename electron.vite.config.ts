import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const { version } = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
  version: string;
};

export default defineConfig({
  main: { resolve: { alias: { '@shared': resolve('src/shared') } } },
  preload: { resolve: { alias: { '@shared': resolve('src/shared') } } },
  renderer: {
    define: { __APP_VERSION__: JSON.stringify(version) },
    resolve: { alias: { '@shared': resolve('src/shared') } },
    plugins: [svelte()],
  },
});
