import { defineConfig } from 'vitest/config';

// base './' : Capacitor(iOS)나 한 파일 HTML로 열어도 에셋 경로가 깨지지 않게 상대 경로로 빌드
export default defineConfig({
  base: './',
  server: { port: 5173 },
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
  test: { include: ['src/**/*.test.ts'] },
});
