/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// base: './' — 나중에 Capacitor(iOS)로 감쌀 때 파일을 상대 경로로 불러오므로 꼭 필요합니다.
export default defineConfig({
  base: './',
  server: { host: true },
  build: {
    outDir: 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 2000, // Phaser 자체가 1MB 이상이라 경고만 끔
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
