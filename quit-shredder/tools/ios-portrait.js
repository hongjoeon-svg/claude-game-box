/* =========================================================================
 * iOS 세로 고정 패치 — `npx cap add ios` 한 다음 한 번 실행
 *   node tools/ios-portrait.js
 * ios/App/App/Info.plist 에서
 *   - 아이폰/아이패드 지원 방향을 '세로'만 남기고
 *   - UIRequiresFullScreen = true (아이패드에서 세로 고정 앱 심사 통과용)
 * ========================================================================= */
var fs = require('fs'), path = require('path');
var file = path.join(__dirname, '..', 'ios', 'App', 'App', 'Info.plist');
if (!fs.existsSync(file)) { console.error('Info.plist 가 없어요. 먼저 npx cap add ios 를 실행하세요.'); process.exit(1); }
var s = fs.readFileSync(file, 'utf8');
var portrait = '<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>';
s = s.replace(/(<key>UISupportedInterfaceOrientations<\/key>\s*)<array>[\s\S]*?<\/array>/, '$1' + portrait);
s = s.replace(/(<key>UISupportedInterfaceOrientations~ipad<\/key>\s*)<array>[\s\S]*?<\/array>/, '$1' + portrait);
if (s.indexOf('UIRequiresFullScreen') < 0) s = s.replace(/<\/dict>\s*<\/plist>\s*$/, '\t<key>UIRequiresFullScreen</key>\n\t<true/>\n</dict>\n</plist>\n');
fs.writeFileSync(file, s);
console.log('세로 고정 완료:', file);
