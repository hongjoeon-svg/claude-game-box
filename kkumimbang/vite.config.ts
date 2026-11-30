import { defineConfig } from 'vite';

// base './' : Capacitor(iOS)에서 열어도 에셋 경로가 깨지지 않게 상대 경로로 빌드
// inlineDynamicImports : 결과를 JS 한 덩어리로 (모음집용 단일 HTML 만들기 쉽게)
export default defineConfig({
  base: './',
  server: { port: 5173 },
  build: {
    target: 'es2020',
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
