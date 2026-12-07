import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The website. It builds to plain files in dist/site that any static host can serve.
 * `base: './'` keeps every path relative, so the same build works at a domain root and in a
 * sub-folder such as a project page.
 */
export default defineConfig({
  root: 'site',
  base: './',
  plugins: [react()],
  build: { outDir: '../dist/site', emptyOutDir: true },
});
