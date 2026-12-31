// 게임 파일(index.html, css, js)만 www/ 로 복사 → Capacitor 가 앱에 넣는 폴더
// 실행: npm run build
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
const items = ['index.html', 'css', 'js'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const it of items) {
  fs.cpSync(path.join(root, it), path.join(out, it), { recursive: true });
}
console.log('www/ 준비 완료:', items.join(', '));
