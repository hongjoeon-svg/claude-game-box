/// <reference types="vitest" />
import { defineConfig } from 'vite';

// base: './' — Capacitor(iOS)로 감쌀 때 상대 경로로 파일을 불러오므로 필요합니다.
export default defineConfig({
  base: './',
  server: { host: true },
  build: { outDir: 'dist', target: 'es2020' },
  test: { include: ['tests/**/*.test.ts'] },
});
