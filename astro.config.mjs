import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import netlify from '@astrojs/netlify';
import node from '@astrojs/node';

// Mesmo padrão do guidon-storeapp-v2: na Netlify (NETLIFY=true) usa o adapter
// Netlify; localmente roda com o servidor Node standalone.
const deployingToNetlify = process.env.NETLIFY === 'true';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: deployingToNetlify ? netlify() : node({ mode: 'standalone' }),
  integrations: [react()],
  build: {
    inlineStylesheets: 'always',
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
