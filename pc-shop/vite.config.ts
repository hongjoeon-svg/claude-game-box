/// <reference types="vitest" />
import { defineConfig } from 'vite';

declare const process: { env: Record<string, string | undefined> };

// base: './' — Capacitor(iOS)로 감쌀 때 상대 경로로 파일을 불러오므로 필요합니다.
// npm run build:app → 앱에 넣을 게임만 빌드 (디버그 페이지 제외)
export default defineConfig(({ mode }) => ({
  base: './',
  server: { host: true },
  build: {
    outDir: 'dist',
    target: 'es2020',
    rollupOptions: { input: (mode === 'app' ? { main: 'index.html' } : { main: 'index.html', debug: 'debug.html' }) as Record<string, string> },
    // Phaser 본체가 약 1.5MB. 앱 안에 파일로 들어가므로 문제 없음
    chunkSizeWarningLimit: 2000,
  },
  test: { include: process.env.SIM ? ['scripts/sim.test.ts'] : ['tests/**/*.test.ts'] },
}));
