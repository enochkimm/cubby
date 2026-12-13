import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/**
 * A content security policy, written into the built page.
 *
 * The page talks to the address it was served from and to nowhere else, and this policy has
 * the browser enforce that whatever the page's code does. On the public site that means it
 * cannot reach a model provider at all. In the local app it can reach only the local app,
 * which is where the keys are kept.
 * It is left out of the development server, which needs inline scripts for live reload.
 */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'self'",
    "connect-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'cubby-content-security-policy',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}

/**
 * The website. It builds to plain files in dist/site that any static host can serve.
 * `base: './'` keeps every path relative, so the same build works at a domain root and in a
 * sub-folder such as a project page.
 */
export default defineConfig({
  root: 'site',
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  // Nothing is inlined as a data: address, small font files included, so the content security
  // policy can go on allowing files from this site only.
  build: { outDir: '../dist/site', emptyOutDir: true, assetsInlineLimit: 0 },
});
