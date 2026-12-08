import { defineConfig } from 'vitest/config';

// base './' : Capacitor(iOS)나 한 파일 HTML로 열어도 에셋 경로가 깨지지 않게 상대 경로로 빌드
// --mode web : 한 파일 HTML용. music/ 음원까지 data URI로 내장
export default defineConfig(({ mode }) => ({
  base: './',
  server: { port: 5173 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: mode === 'web' ? 50_000_000 : 4096,
  },
  test: { include: ['src/**/*.test.ts'] },
}));
