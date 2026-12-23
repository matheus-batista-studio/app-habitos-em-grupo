import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const api = loadEnv(mode, import.meta.dirname, 'VITE_').VITE_SUPABASE_URL;
  const regras = [
    "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
    `img-src 'self' blob: data: ${api}`, "media-src 'self' blob:", `connect-src ${api}`, "manifest-src 'self'", "base-uri 'none'", "form-action 'none'",
  ].join('; ');
  return {
    base: './',
    build: { outDir: mode === 'production' ? '../teste' : 'dist', emptyOutDir: true, assetsInlineLimit: 0 },
    plugins: [react(), { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: regras }, injectTo: 'head-prepend' }] }],
  };
});
