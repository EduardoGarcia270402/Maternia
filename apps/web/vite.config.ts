import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const puerto = (n: string, d: number) => Number(process.env[n] || d);
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@maternia/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)) } },
  // Mismo origen que el gateway de producción: así las cookies de sesión funcionan sin CORS.
  server: {
    proxy: {
      '/api/identidad': `http://127.0.0.1:${puerto('IDENTIDAD_PORT', 3001)}`,
      '/api/clinico': `http://127.0.0.1:${puerto('CLINICO_PORT', 3002)}`,
      '/api/comunicaciones': `http://127.0.0.1:${puerto('COMUNICACIONES_PORT', 3003)}`
    }
  },
  test: {
    environment: 'jsdom', globals: true, setupFiles: ['./src/pruebas/setup.ts'], include: ['src/**/*.test.{ts,tsx}'],
    coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['src/main.tsx', 'src/App.tsx', 'src/Shell.tsx', 'src/**/*.test.*', 'src/pruebas/**', 'src/paginas/**'], reporter: ['text-summary', 'lcov'], thresholds: { lines: 80, statements: 80, functions: 75, branches: 70 } }
  }
});
