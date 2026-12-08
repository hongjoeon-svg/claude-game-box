// 스티커 그림 (코드로 그린 오리지널 디자인).
// 모든 그림은 [-50, 50] 단위 박스 안에 그린다. 흰 다이컷 테두리는 assets.ts 가 자동으로 덧붙인다.
import { heartPath, starPath } from '../ui/draw';

type Art = (c: CanvasRenderingContext2D) => void;

const INK = '#5b4560';

/** 채우기 + 같은 계열 진한 외곽선 */
function fs(c: CanvasRenderingContext2D, fill: string, stroke: string, lw = 4) {
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = stroke;
  c.stroke();
}
function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}
function ellipse(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}
/** 반짝 하이라이트 */
function shine(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = -0.6) {
  c.fillStyle = 'rgba(255,255,255,0.75)';
  ellipse(c, x, y, rx, ry, rot);
  c.fill();
}
/** 귀여운 얼굴: 눈, 볼터치, 입 */
function face(c: CanvasRenderingContext2D, x: number, y: number, s = 1, mouth: 'w' | 'smile' | 'o' | 'none' = 'w', blush = '#ff9ec0') {
  c.fillStyle = INK;
  circle(c, x - 11 * s, y, 3.6 * s); c.fill();
  circle(c, x + 11 * s, y, 3.6 * s); c.fill();
  c.fillStyle = '#fff';
  circle(c, x - 12 * s, y - 1.3 * s, 1.2 * s); c.fill();
  circle(c, x + 10 * s, y - 1.3 * s, 1.2 * s); c.fill();
  c.fillStyle = blush;
  c.globalAlpha = 0.75;
  ellipse(c, x - 18 * s, y + 7 * s, 5 * s, 3 * s); c.fill();
  ellipse(c, x + 18 * s, y + 7 * s, 5 * s, 3 * s); c.fill();
  c.globalAlpha = 1;
  c.strokeStyle = INK;
  c.lineWidth = 2.4 * s;
  c.beginPath();
  if (mouth === 'w') {
    c.moveTo(x - 5 * s, y + 6 * s);
    c.quadraticCurveTo(x - 2.5 * s, y + 9.5 * s, x, y + 6.5 * s);
    c.quadraticCurveTo(x + 2.5 * s, y + 9.5 * s, x + 5 * s, y + 6 * s);
    c.stroke();
  } else if (mouth === 'smile') {
    c.arc(x, y + 4 * s, 5 * s, 0.2, Math.PI - 0.2);
    c.stroke();
  } else if (mouth === 'o') {
    c.fillStyle = INK;
    ellipse(c, x, y + 7 * s, 2.4 * s, 2.8 * s);
    c.fill();
  }
}

export const STICKER_ART: Record<string, Art> = {
  // ───── 기본 ─────
  heart(c) {
    heartPath(c, 0, 6, 100);
    fs(c, '#ff8fb8', '#e8679a', 4.5);
    shine(c, -20, -16, 9, 5.5);
    face(c, 0, 2, 0.9, 'w', '#ff5f97');
  },
  star(c) {
    c.lineJoin = 'round';
    starPath(c, 0, 4, 50, 0.5);
    c.lineWidth = 10; c.strokeStyle = '#f2b52e'; c.stroke();
    c.lineWidth = 5; c.strokeStyle = '#ffd96b'; c.stroke();
    c.fillStyle = '#ffd96b'; c.fill();
    shine(c, -10, -14, 6, 3.5);
    face(c, 0, 8, 0.8, 'smile', '#ffab6b');
  },
  bear(c) {
    circle(c, -28, -26, 14); fs(c, '#c8996b', '#8d6440');
    circle(c, 28, -26, 14); fs(c, '#c8996b', '#8d6440');
    circle(c, -28, -26, 7); c.fillStyle = '#f2c7a6'; c.fill();
    circle(c, 28, -26, 7); c.fill();
    ellipse(c, 0, 6, 40, 36); fs(c, '#c8996b', '#8d6440');
    ellipse(c, 0, 17, 15, 11); c.fillStyle = '#f5dcc0'; c.fill();
    ellipse(c, 0, 12, 5, 3.6); c.fillStyle = INK; c.fill();
    face(c, 0, 2, 1, 'none');
    c.strokeStyle = INK; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(0, 15); c.lineTo(0, 19);
    c.moveTo(-4, 21); c.quadraticCurveTo(0, 24, 4, 21); c.stroke();
    shine(c, -22, -10, 6, 3.5);
  },
  cat(c) {
    c.beginPath();
    c.moveTo(-38, -10); c.lineTo(-34, -42); c.lineTo(-12, -28);
    c.lineTo(12, -28); c.lineTo(34, -42); c.lineTo(38, -10);
    c.closePath(); fs(c, '#f6f2f8', '#9a90a3');
    ellipse(c, 0, 6, 42, 34); fs(c, '#f6f2f8', '#9a90a3');
    c.beginPath(); c.moveTo(-33, -36); c.lineTo(-30, -20); c.lineTo(-20, -26); c.closePath(); c.fillStyle = '#ffc4d8'; c.fill();
    c.beginPath(); c.moveTo(33, -36); c.lineTo(30, -20); c.lineTo(20, -26); c.closePath(); c.fill();
    c.strokeStyle = '#c4b8cc'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(-6, -26); c.lineTo(-6, -16); c.moveTo(0, -28); c.lineTo(0, -16); c.moveTo(6, -26); c.lineTo(6, -16); c.stroke();
    face(c, 0, 6, 1, 'w');
    c.beginPath(); c.moveTo(-3, 10); c.lineTo(3, 10); c.lineTo(0, 13); c.closePath(); c.fillStyle = '#ff8fb0'; c.fill();
    c.strokeStyle = '#b3a8bb'; c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-26, 12); c.lineTo(-42, 9); c.moveTo(-26, 16); c.lineTo(-41, 18);
    c.moveTo(26, 12); c.lineTo(42, 9); c.moveTo(26, 16); c.lineTo(41, 18);
    c.stroke();
  },
  flower(c) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      circle(c, Math.cos(a) * 25, Math.sin(a) * 25, 20); fs(c, '#c6a8ff', '#9677e3');
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      circle(c, Math.cos(a) * 25, Math.sin(a) * 25, 16); c.fillStyle = '#c6a8ff'; c.fill();
    }
    circle(c, 0, 0, 17); fs(c, '#ffe07a', '#f0b429');
    face(c, 0, -2, 0.6, 'smile', '#ffa36b');
    shine(c, -25, -22, 5, 3);
  },
  cloud(c) {
    c.beginPath();
    c.arc(-22, 8, 20, Math.PI * 0.5, Math.PI * 1.5);
    c.arc(-8, -12, 18, Math.PI * 1.1, Math.PI * 1.9);
    c.arc(16, -10, 20, Math.PI * 1.2, Math.PI * 2);
    c.arc(26, 10, 18, Math.PI * 1.5, Math.PI * 0.5);
    c.closePath();
    fs(c, '#eef8ff', '#86c3f5', 4.5);
    face(c, 2, 6, 0.85, 'w', '#ffb3cf');
    shine(c, -14, -14, 7, 3.5);
  },

  // ───── 과일 ─────
  strawberry(c) {
    c.beginPath();
    c.moveTo(0, 44);
    c.bezierCurveTo(-30, 30, -42, -6, -30, -20);
    c.bezierCurveTo(-18, -32, 18, -32, 30, -20);
    c.bezierCurveTo(42, -6, 30, 30, 0, 44);
    fs(c, '#ff6f8e', '#de4a70');
    c.fillStyle = '#ffe58a';
    [[-16, -8], [0, -12], [16, -8], [-10, 8], [10, 8], [0, 24], [-20, 10], [20, 10]].forEach(([x, y]) => { ellipse(c, x, y, 2.2, 3.2); c.fill(); });
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      c.lineTo(Math.cos(a) * 24, -24 + Math.sin(a) * 9);
      c.lineTo(Math.cos(a + 0.4) * 9, -30 + Math.sin(a + 0.4) * 4);
    }
    c.closePath(); fs(c, '#7fd18b', '#4ea85c', 3);
    shine(c, -18, -14, 5, 3);
  },
  cherry(c) {
    c.strokeStyle = '#5ea35d'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-16, 14); c.quadraticCurveTo(-8, -18, 8, -36); c.moveTo(18, 18); c.quadraticCurveTo(14, -10, 8, -36); c.stroke();
    ellipse(c, 18, -34, 14, 7, -0.4); fs(c, '#8fdc8a', '#5ea35d', 3);
    circle(c, -18, 22, 18); fs(c, '#ff5d7a', '#d63c5c');
    circle(c, 18, 26, 18); fs(c, '#ff6f8a', '#d63c5c');
    shine(c, -24, 15, 5, 3); shine(c, 12, 19, 5, 3);
  },
  lemon(c) {
    circle(c, 0, 0, 42); fs(c, '#ffd84a', '#e9b623', 4.5);
    circle(c, 0, 0, 34); c.fillStyle = '#fff8cf'; c.fill();
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 + 0.06, a1 = ((i + 1) / 8) * Math.PI * 2 - 0.06;
      c.beginPath(); c.moveTo(Math.cos((a0 + a1) / 2) * 4, Math.sin((a0 + a1) / 2) * 4);
      c.arc(0, 0, 30, a0, a1); c.closePath();
      c.fillStyle = '#ffe36b'; c.fill();
    }
    shine(c, -20, -24, 7, 3.5);
  },
  melon(c) {
    circle(c, 0, 2, 42); fs(c, '#86d68f', '#4b9e59', 4.5);
    c.strokeStyle = '#3f8c4d'; c.lineWidth = 5;
    for (const x of [-26, -9, 9, 26]) {
      c.beginPath(); c.moveTo(x * 0.5, -38);
      c.bezierCurveTo(x - 6, -14, x + 6, 10, x * 0.6, 42); c.stroke();
    }
    face(c, 0, 6, 0.85, 'w', '#ff8fa8');
    shine(c, -22, -20, 8, 4);
  },
  grape(c) {
    ellipse(c, 14, -36, 15, 7, 0.4); fs(c, '#8fdc8a', '#5ea35d', 3);
    const pts = [[-20, -18], [0, -20], [20, -18], [-10, 0], [10, 0], [-20, 18], [20, 18], [0, 18], [-8, 34], [8, 34]];
    pts.forEach(([x, y]) => { circle(c, x, y, 12); fs(c, '#b48cff', '#8a5fdf', 3.5); });
    pts.forEach(([x, y]) => shine(c, x - 4, y - 4, 3, 1.8));
  },
  apple(c) {
    c.beginPath();
    c.moveTo(0, -22);
    c.bezierCurveTo(-20, -38, -48, -24, -40, 6);
    c.bezierCurveTo(-34, 36, -12, 46, 0, 38);
    c.bezierCurveTo(12, 46, 34, 36, 40, 6);
    c.bezierCurveTo(48, -24, 20, -38, 0, -22);
    fs(c, '#a8e07a', '#6fb34a');
    c.strokeStyle = '#8d6440'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(0, -22); c.quadraticCurveTo(2, -36, 6, -42); c.stroke();
    ellipse(c, 18, -36, 12, 6, -0.3); fs(c, '#7fd18b', '#4ea85c', 3);
    face(c, 0, 6, 0.85, 'smile');
    shine(c, -22, -10, 6, 3.5);
  },

  // ───── 밤하늘 ─────
  moon(c) {
    c.beginPath();
    c.arc(0, 0, 42, 0.6, Math.PI * 2 - 0.6, false);
    c.arc(22, -4, 30, Math.PI * 2 - 1.2, 1.25, true);
    c.closePath();
    fs(c, '#ffe27a', '#efb92f', 4.5);
    c.strokeStyle = INK; c.lineWidth = 2.4;
    c.beginPath(); c.arc(-22, -4, 4, 0.2, Math.PI - 0.2); c.stroke();
    c.beginPath(); c.arc(-14, 12, 3.5, 0.1, Math.PI - 0.1); c.stroke();
    c.fillStyle = '#ffab8b'; c.globalAlpha = 0.7; ellipse(c, -28, 8, 4.5, 3); c.fill(); c.globalAlpha = 1;
    shine(c, -26, -22, 6, 3);
  },
  planet(c) {
    ellipse(c, 0, 4, 48, 14, -0.35);
    c.lineWidth = 7; c.strokeStyle = '#ff9ec7'; c.stroke();
    circle(c, 0, 0, 30); fs(c, '#c6a8ff', '#8f6fe0');
    c.save(); circle(c, 0, 0, 30); c.clip();
    c.fillStyle = '#b392ff'; c.fillRect(-32, -6, 64, 7); c.fillRect(-32, 10, 64, 5); c.restore();
    c.beginPath(); c.ellipse(0, 4, 48, 14, -0.35, -0.15, Math.PI + 0.15, false);
    c.lineWidth = 7; c.strokeStyle = '#ff9ec7'; c.stroke();
    shine(c, -12, -16, 6, 3.5);
  },
  shooting(c) {
    const cols = ['#ffb3cf', '#ffe07a', '#9fdcff'];
    cols.forEach((col, i) => {
      c.strokeStyle = col; c.lineWidth = 8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-42, 26 + i * 10 - 10); c.lineTo(4, -2 + i * 10 - 10); c.stroke();
    });
    c.lineJoin = 'round';
    starPath(c, 16, -12, 28, 0.5, 5, -Math.PI / 2 + 0.3);
    c.lineWidth = 8; c.strokeStyle = '#f2b52e'; c.stroke();
    c.lineWidth = 4; c.strokeStyle = '#ffd96b'; c.stroke();
    c.fillStyle = '#ffd96b'; c.fill();
    shine(c, 10, -20, 4, 2.5);
  },
  rocket(c) {
    c.beginPath(); c.moveTo(-10, 30); c.quadraticCurveTo(0, 54, 10, 30); c.closePath(); fs(c, '#ffd96b', '#f39a3c', 3);
    c.beginPath(); c.moveTo(-16, 10); c.lineTo(-32, 30); c.lineTo(-14, 28); c.closePath(); fs(c, '#ff8fb8', '#e8679a', 3);
    c.beginPath(); c.moveTo(16, 10); c.lineTo(32, 30); c.lineTo(14, 28); c.closePath(); fs(c, '#ff8fb8', '#e8679a', 3);
    c.beginPath();
    c.moveTo(0, -46);
    c.bezierCurveTo(24, -28, 22, 10, 16, 30);
    c.lineTo(-16, 30);
    c.bezierCurveTo(-22, 10, -24, -28, 0, -46);
    fs(c, '#eef6ff', '#7fb5e8');
    circle(c, 0, -10, 10); fs(c, '#8ccaff', '#5b95cf', 3.5);
    shine(c, -3, -13, 3.5, 2);
  },
  sparkle(c) {
    const sp = (x: number, y: number, r: number) => {
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 - Math.PI / 2;
        c.quadraticCurveTo(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r);
        const b = a + Math.PI / 2;
        c.quadraticCurveTo(x, y, x + Math.cos(b) * r, y + Math.sin(b) * r);
      }
      c.closePath();
    };
    sp(-6, 4, 42); fs(c, '#a8dcff', '#66aee6', 4);
    sp(28, -28, 16); fs(c, '#ffe07a', '#efb92f', 3);
    sp(30, 28, 10); fs(c, '#ffb3cf', '#e8679a', 2.5);
    shine(c, -12, -6, 4, 2.4);
  },
  ufo(c) {
    ellipse(c, 0, -10, 20, 20); fs(c, 'rgba(200,245,235,0.95)', '#45bfa0', 3.5);
    ellipse(c, 0, 6, 46, 16); fs(c, '#7fdcc4', '#3fa78a');
    ellipse(c, 0, 2, 30, 6); c.fillStyle = '#a9eedd'; c.fill();
    [-28, -10, 10, 28].forEach((x, i) => { circle(c, x, 12, 4); c.fillStyle = i % 2 ? '#ffd96b' : '#ff9ec7'; c.fill(); });
    face(c, 0, -12, 0.5, 'smile');
    shine(c, -8, -20, 5, 3);
  },

  // ───── 러블리 ─────
  ribbon(c) {
    c.beginPath(); c.moveTo(-6, 6); c.lineTo(-22, 42); c.lineTo(-12, 38); c.lineTo(-6, 46); c.lineTo(2, 10); c.closePath(); fs(c, '#ff8fb8', '#e2588f', 3.5);
    c.beginPath(); c.moveTo(6, 6); c.lineTo(22, 42); c.lineTo(12, 38); c.lineTo(6, 46); c.lineTo(-2, 10); c.closePath(); fs(c, '#ff8fb8', '#e2588f', 3.5);
    c.beginPath(); c.moveTo(0, -2); c.bezierCurveTo(-20, -34, -50, -24, -44, -2); c.bezierCurveTo(-40, 18, -16, 12, 0, -2); fs(c, '#ff9ec4', '#e2588f');
    c.beginPath(); c.moveTo(0, -2); c.bezierCurveTo(20, -34, 50, -24, 44, -2); c.bezierCurveTo(40, 18, 16, 12, 0, -2); fs(c, '#ff9ec4', '#e2588f');
    ellipse(c, 0, -2, 10, 12); fs(c, '#ff7aa8', '#e2588f');
    shine(c, -30, -14, 6, 3); shine(c, 26, -14, 5, 2.5);
  },
  balloon(c) {
    c.strokeStyle = '#b3a8bb'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(0, 26); c.bezierCurveTo(-10, 34, 10, 40, -2, 50); c.stroke();
    heartPath(c, 0, -6, 90); fs(c, '#ff7aa8', '#e2588f');
    c.beginPath(); c.moveTo(-5, 27); c.lineTo(5, 27); c.lineTo(0, 22); c.closePath(); c.fillStyle = '#e2588f'; c.fill();
    shine(c, -18, -24, 8, 5);
    shine(c, -26, -12, 3, 2);
  },
  butterfly(c) {
    const wing = (sx: number) => {
      ellipse(c, sx * 22, -14, 22, 20, sx * 0.5); fs(c, '#9fd0ff', '#5b95cf');
      ellipse(c, sx * 18, 20, 15, 14, -sx * 0.4); fs(c, '#c6a8ff', '#8f6fe0');
      circle(c, sx * 24, -16, 6); c.fillStyle = '#fff'; c.fill();
      circle(c, sx * 18, 20, 4); c.fillStyle = '#ffe07a'; c.fill();
    };
    wing(-1); wing(1);
    ellipse(c, 0, 4, 6, 26); fs(c, '#7a6683', INK, 2.5);
    c.strokeStyle = INK; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(-2, -20); c.quadraticCurveTo(-8, -36, -14, -40); c.moveTo(2, -20); c.quadraticCurveTo(8, -36, 14, -40); c.stroke();
  },
  rainbow(c) {
    const cols = ['#ff9ec4', '#ffd96b', '#8fe0c4', '#8ccaff'];
    cols.forEach((col, i) => {
      c.strokeStyle = col; c.lineWidth = 9; c.lineCap = 'butt';
      c.beginPath(); c.arc(0, 18, 40 - i * 9, Math.PI, 0); c.stroke();
    });
    const puff = (x: number) => {
      c.beginPath(); c.arc(x - 8, 22, 9, 0, Math.PI * 2); c.arc(x + 4, 18, 11, 0, Math.PI * 2); c.arc(x + 14, 24, 8, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.strokeStyle = '#a6d4f5'; c.lineWidth = 2.5; c.stroke();
      c.beginPath(); c.arc(x - 8, 22, 7.5, 0, Math.PI * 2); c.arc(x + 4, 18, 9.5, 0, Math.PI * 2); c.arc(x + 14, 24, 6.5, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
    };
    puff(-38); puff(34);
  },
  smile(c) {
    circle(c, 0, 0, 42); fs(c, '#ffdf5e', '#f0b429', 4.5);
    c.fillStyle = INK;
    ellipse(c, -14, -8, 5, 8); c.fill();
    ellipse(c, 14, -8, 5, 8); c.fill();
    c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.arc(0, 4, 20, 0.25, Math.PI - 0.25); c.stroke();
    c.fillStyle = '#ffa36b'; c.globalAlpha = 0.6;
    ellipse(c, -26, 10, 6, 4); c.fill(); ellipse(c, 26, 10, 6, 4); c.fill(); c.globalAlpha = 1;
    shine(c, -20, -24, 8, 4);
  },
  clover(c) {
    c.strokeStyle = '#4ea85c'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(6, 30, 18, 46); c.stroke();
    for (let i = 0; i < 4; i++) {
      c.save(); c.rotate((i * Math.PI) / 2 + Math.PI / 4);
      c.translate(0, -19); c.rotate(Math.PI);
      heartPath(c, 0, 0, 40); fs(c, '#8fdc8a', '#4ea85c', 3.5);
      c.restore();
    }
    circle(c, 0, 0, 5); c.fillStyle = '#6fc27a'; c.fill();
    shine(c, -20, -12, 4, 2.5);
  },

  // ───── 동물친구 ─────
  puppy(c) {
    ellipse(c, 0, 4, 38, 34); fs(c, '#f2d3ae', '#b0855c');
    ellipse(c, -36, 2, 12, 24, 0.3); fs(c, '#a8754a', '#7d5434');
    ellipse(c, 36, 2, 12, 24, -0.3); fs(c, '#a8754a', '#7d5434');
    ellipse(c, 14, -10, 12, 10); c.fillStyle = '#d9a779'; c.fill();
    face(c, 0, 2, 1, 'none');
    ellipse(c, 0, 12, 5.5, 4); c.fillStyle = INK; c.fill();
    c.strokeStyle = INK; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(-5, 19); c.quadraticCurveTo(-2.5, 22, 0, 18); c.quadraticCurveTo(2.5, 22, 5, 19); c.stroke();
    ellipse(c, 2, 25, 4, 5); c.fillStyle = '#ff8fa8'; c.fill();
  },
  bunny(c) {
    ellipse(c, -15, -30, 10, 22, -0.15); fs(c, '#fbf8fd', '#a99db3');
    ellipse(c, 15, -30, 10, 22, 0.15); fs(c, '#fbf8fd', '#a99db3');
    ellipse(c, -15, -28, 4.5, 14, -0.15); c.fillStyle = '#ffc4d8'; c.fill();
    ellipse(c, 15, -28, 4.5, 14, 0.15); c.fill();
    ellipse(c, 0, 14, 38, 30); fs(c, '#fbf8fd', '#a99db3');
    face(c, 0, 12, 1, 'w');
    c.beginPath(); c.moveTo(-3, 16); c.lineTo(3, 16); c.lineTo(0, 19); c.closePath(); c.fillStyle = '#ff8fb0'; c.fill();
  },
  duck(c) {
    circle(c, 0, 2, 38); fs(c, '#ffe27a', '#efb92f');
    c.strokeStyle = '#efb92f'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-4, -36); c.quadraticCurveTo(0, -46, 6, -42); c.moveTo(2, -36); c.quadraticCurveTo(8, -44, 12, -38); c.stroke();
    face(c, 0, -2, 1, 'none', '#ffa36b');
    ellipse(c, 0, 12, 14, 7); fs(c, '#ffab5c', '#e8833a', 3);
    c.strokeStyle = '#e8833a'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-10, 12); c.lineTo(10, 12); c.stroke();
    shine(c, -20, -16, 6, 3.5);
  },
  penguin(c) {
    ellipse(c, 0, 4, 40, 38); fs(c, '#5f74a6', '#3f5280');
    c.beginPath();
    c.moveTo(0, -14);
    c.bezierCurveTo(-14, -30, -34, -16, -28, 6);
    c.bezierCurveTo(-24, 30, 24, 30, 28, 6);
    c.bezierCurveTo(34, -16, 14, -30, 0, -14);
    c.fillStyle = '#fbf8fd'; c.fill();
    face(c, 0, 0, 0.95, 'none');
    c.beginPath(); c.moveTo(-6, 6); c.lineTo(6, 6); c.lineTo(0, 13); c.closePath(); fs(c, '#ffb35c', '#e8833a', 2);
    shine(c, -24, -22, 6, 3.5);
  },
  frog(c) {
    circle(c, -20, -22, 14); fs(c, '#8fdc8a', '#4ea85c');
    circle(c, 20, -22, 14); fs(c, '#8fdc8a', '#4ea85c');
    ellipse(c, 0, 8, 42, 30); fs(c, '#8fdc8a', '#4ea85c');
    circle(c, -20, -22, 8); c.fillStyle = '#fff'; c.fill();
    circle(c, 20, -22, 8); c.fill();
    c.fillStyle = INK; circle(c, -19, -21, 4); c.fill(); circle(c, 21, -21, 4); c.fill();
    c.strokeStyle = INK; c.lineWidth = 2.6;
    c.beginPath(); c.arc(0, 4, 18, 0.35, Math.PI - 0.35); c.stroke();
    c.fillStyle = '#ff9ec0'; c.globalAlpha = 0.8;
    ellipse(c, -28, 10, 6, 4); c.fill(); ellipse(c, 28, 10, 6, 4); c.fill(); c.globalAlpha = 1;
  },
  pig(c) {
    c.beginPath(); c.moveTo(-34, -14); c.lineTo(-30, -40); c.lineTo(-12, -28); c.closePath(); fs(c, '#ffb8cf', '#e5799f');
    c.beginPath(); c.moveTo(34, -14); c.lineTo(30, -40); c.lineTo(12, -28); c.closePath(); fs(c, '#ffb8cf', '#e5799f');
    ellipse(c, 0, 4, 42, 36); fs(c, '#ffc4d8', '#e5799f');
    face(c, 0, -4, 1, 'none');
    ellipse(c, 0, 12, 13, 9); fs(c, '#ff9ec0', '#e5799f', 3);
    c.fillStyle = '#c95a83'; ellipse(c, -4.5, 12, 2.4, 3.4); c.fill(); ellipse(c, 4.5, 12, 2.4, 3.4); c.fill();
    shine(c, -24, -14, 6, 3.5);
  },

  // ───── 말랑 디저트 ─────
  macaron(c) {
    rrect(c, -40, 2, 80, 26, 13); fs(c, '#ff9ec4', '#e2588f');
    rrect(c, -36, -8, 72, 14, 7); fs(c, '#fff4f8', '#e8b9cc', 3);
    rrect(c, -40, -32, 80, 28, 14); fs(c, '#ff9ec4', '#e2588f');
    face(c, 0, -20, 0.75, 'w', '#ff6f9f');
    shine(c, -24, -26, 7, 3);
  },
  cupcake(c) {
    c.beginPath(); c.moveTo(-30, 6); c.lineTo(30, 6); c.lineTo(22, 44); c.lineTo(-22, 44); c.closePath(); fs(c, '#ffd0e0', '#e5799f');
    c.strokeStyle = '#e5799f'; c.lineWidth = 2.5;
    c.beginPath(); for (const x of [-14, 0, 14]) { c.moveTo(x * 1.3, 8); c.lineTo(x, 42); } c.stroke();
    c.beginPath();
    c.moveTo(-36, 8);
    c.bezierCurveTo(-44, -10, -26, -22, -14, -20);
    c.bezierCurveTo(-14, -38, 14, -38, 14, -20);
    c.bezierCurveTo(26, -22, 44, -10, 36, 8);
    c.closePath(); fs(c, '#c6a8ff', '#8f6fe0');
    circle(c, 0, -38, 8); fs(c, '#ff5d7a', '#d63c5c', 3);
    [[-18, -6, '#ffe07a'], [10, -14, '#8fe0c4'], [20, -2, '#fff'], [-4, -4, '#ff9ec4']].forEach(([x, y, col]) => {
      c.fillStyle = col as string; rrect(c, (x as number) - 4, (y as number) - 1.5, 8, 3, 1.5); c.fill();
    });
  },
  donut(c) {
    circle(c, 0, 0, 42); fs(c, '#e8b884', '#b07a48');
    c.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 36 + (i % 2 ? 3 : -2);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath(); c.fillStyle = '#8a5a3c'; c.fill();
    circle(c, 0, 0, 13); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#b07a48'; c.stroke();
    const cols = ['#ff9ec4', '#ffe07a', '#8fe0c4', '#8ccaff', '#fff'];
    for (let i = 0; i < 12; i++) {
      const a = i * 0.53 + 0.2, r = 22 + (i % 3) * 4;
      c.save(); c.translate(Math.cos(a) * r, Math.sin(a) * r); c.rotate(a * 2);
      c.fillStyle = cols[i % cols.length]; rrect(c, -4, -1.5, 8, 3, 1.5); c.fill(); c.restore();
    }
    shine(c, -22, -24, 6, 3);
  },
  icecream(c) {
    c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0); c.lineTo(0, 48); c.closePath(); fs(c, '#f2c58d', '#c8914f');
    c.strokeStyle = '#c8914f'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-14, 6); c.lineTo(8, 30); c.moveTo(0, 4); c.lineTo(14, 18); c.moveTo(14, 6); c.lineTo(-8, 30); c.moveTo(0, 4); c.lineTo(-14, 18); c.stroke();
    circle(c, 0, -14, 28); fs(c, '#a8ecd8', '#4cbf9f');
    c.beginPath(); c.moveTo(-28, -8); c.quadraticCurveTo(-20, 8, -12, -2); c.quadraticCurveTo(-4, 10, 4, -2); c.quadraticCurveTo(14, 8, 28, -8); c.lineTo(28, -12); c.lineTo(-28, -12); c.closePath(); c.fillStyle = '#a8ecd8'; c.fill();
    c.fillStyle = '#6b4a3a';
    [[-12, -24], [8, -28], [14, -12], [-4, -14]].forEach(([x, y]) => { ellipse(c, x, y, 2.4, 3.6, 0.6); c.fill(); });
    face(c, 0, -14, 0.6, 'w');
    shine(c, -14, -32, 5, 3);
  },
  pudding(c) {
    c.beginPath(); c.moveTo(-26, -18); c.lineTo(26, -18); c.lineTo(38, 30); c.lineTo(-38, 30); c.closePath(); fs(c, '#ffe58a', '#e9b623');
    c.beginPath(); c.moveTo(-26, -18); c.lineTo(26, -18); c.lineTo(28, -8); c.quadraticCurveTo(20, 4, 14, -6); c.quadraticCurveTo(4, 8, -6, -6); c.quadraticCurveTo(-16, 6, -28, -8); c.closePath(); c.fillStyle = '#a8653a'; c.fill();
    ellipse(c, 0, 32, 46, 8); fs(c, '#eef6ff', '#a6c4e0', 3);
    circle(c, 0, -26, 8); fs(c, '#ff5d7a', '#d63c5c', 3);
    face(c, 0, 10, 0.75, 'w');
  },
  cookie(c) {
    c.beginPath();
    c.arc(0, 0, 42, -0.5, Math.PI * 2 - 1.1);
    c.arc(34, -22, 12, Math.PI * 0.9, Math.PI * 0.05, true);
    c.closePath(); fs(c, '#d9a46a', '#a8723f', 4.5);
    c.fillStyle = '#6b4a3a';
    [[-18, -18], [-24, 8], [-4, 20], [16, 14], [4, -4], [-8, -30], [24, 28], [-28, 26]].forEach(([x, y]) => { ellipse(c, x, y, 4.5, 4, x * 0.1); c.fill(); });
    shine(c, -24, -24, 6, 3);
  },
};

function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
