// iOS 프로젝트를 세로 고정으로: Info.plist 의 회전 방향을 Portrait 하나만 남김
// 실행: npm run ios:portrait  (npx cap add ios 한 다음 한 번)
const fs = require('fs');
const path = require('path');

const plist = path.join(__dirname, '..', 'ios', 'App', 'App', 'Info.plist');
if (!fs.existsSync(plist)) {
  console.error('ios/App/App/Info.plist 가 없어요. 먼저 npx cap add ios 를 실행하세요.');
  process.exit(1);
}
let s = fs.readFileSync(plist, 'utf8');
const portrait = '<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>';
for (const key of ['UISupportedInterfaceOrientations', 'UISupportedInterfaceOrientations~ipad']) {
  const re = new RegExp(`(<key>${key.replace('~', '\\~')}</key>\\s*)<array>[\\s\\S]*?</array>`);
  if (re.test(s)) s = s.replace(re, `$1${portrait}`);
}
// iPad 멀티태스킹(화면 분할) 끄기 → 세로 고정이 iPad 에서도 지켜짐
if (!s.includes('<key>UIRequiresFullScreen</key>')) {
  s = s.replace(/<\/dict>\s*<\/plist>\s*$/, '\t<key>UIRequiresFullScreen</key>\n\t<true/>\n</dict>\n</plist>\n');
}
fs.writeFileSync(plist, s);
console.log('세로 고정 완료:', plist);
