// vite build 결과(dist/)를 JS를 인라인한 HTML 한 장으로 합쳐
// 저장소 루트의 sumbakkochil.html 로 내보낸다 (GitHub Pages 게임 모음용).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
let html = readFileSync(join(dist, 'index.html'), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*href="\.?\/?([^"]+)"[^>]*>/g, (_, href) => {
  const css = readFileSync(join(dist, href), 'utf8');
  return `<style>${css}</style>`;
});
html = html.replace(/<script type="module" crossorigin src="\.?\/?([^"]+)"><\/script>/g, (_, src) => {
  const js = readFileSync(join(dist, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">${js}</script>`;
});
if (/(href|src)="\.?\/?assets\//.test(html)) throw new Error('인라인되지 않은 asset 참조가 남아 있음');

const PUBLIC = 'https://hongjoeon-svg.github.io/claude-game-box/sumbakkochil.html';
html = html.replace(
  '<title>',
  `<meta name="description" content="몸에 색을 칠해서 배경에 숨어라! 스포이드로 색을 콕 찍어 편의점 진열대와 똑같이 칠하는 위장 퍼즐">
    <meta property="og:type" content="website">
    <meta property="og:title" content="숨바꼭칠">
    <meta property="og:description" content="몸에 색을 칠해서 배경에 숨어라! 위장 점수 0~100점">
    <meta property="og:url" content="${PUBLIC}">
    <title>`,
);

const out = resolve(root, '..', 'sumbakkochil.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(1)} KB)`);
