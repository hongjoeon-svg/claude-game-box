// =====================================================================
//  ?debug 손맛 튜닝 패널 — 슬라이더로 물리 수치를 실시간 변경
//  마음에 드는 값이 나오면 "값 복사" → src/config.ts 에 붙여 넣기
// =====================================================================
import { tuning, type Tuning } from '../config';

interface SliderDef {
  key: keyof Tuning;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderDef[] = [
  { key: 'maxBrakeDecel', label: '최대 감속 m/s²', min: 0.5, max: 6, step: 0.05 },
  { key: 'brakeRampUp', label: '브레이크 차오름 /s', min: 0.3, max: 10, step: 0.1 },
  { key: 'brakeRampDown', label: '브레이크 풀림 /s', min: 0.3, max: 12, step: 0.1 },
  { key: 'brakeCurve', label: '브레이크 곡선', min: 0.5, max: 3, step: 0.05 },
  { key: 'coastDecel', label: '관성 저항 m/s²', min: 0, max: 0.5, step: 0.01 },
  { key: 'lowSpeedDrag', label: '저속 저항 m/s²', min: 0, max: 1.5, step: 0.05 },
  { key: 'lowSpeedDragBelow', label: '저속 기준 m/s', min: 0, max: 4, step: 0.1 },
  { key: 'testSpeedKmh', label: '시험 속도 km/h', min: 20, max: 130, step: 1 },
  { key: 'leadTime', label: '여유 주행 초', min: 0.5, max: 8, step: 0.1 },
  { key: 'nominalBrakeRatio', label: '기준 브레이크 비율', min: 0.3, max: 1, step: 0.05 },
];

export class DebugPanel {
  readonly el: HTMLDivElement;
  private info: HTMLDivElement;

  constructor(parent: HTMLElement, onChange: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'debug collapsed';
    this.el.innerHTML = `<h4>🔧 손맛 튜닝 <span>▾</span></h4><div class="debug-body"></div>`;
    const body = this.el.querySelector('.debug-body') as HTMLDivElement;
    this.el.querySelector('h4')!.addEventListener('click', () => this.el.classList.toggle('collapsed'));
    for (const s of SLIDERS) {
      const lab = document.createElement('label');
      const val = document.createElement('span');
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(s.min);
      input.max = String(s.max);
      input.step = String(s.step);
      input.value = String(tuning[s.key]);
      val.textContent = String(tuning[s.key]);
      input.addEventListener('input', () => {
        (tuning as Record<string, number>)[s.key] = parseFloat(input.value);
        val.textContent = input.value;
        onChange();
      });
      lab.append(s.label, val, input);
      body.append(lab);
    }
    const copy = document.createElement('button');
    copy.textContent = '현재 값 복사 (config.ts 용)';
    copy.addEventListener('click', async () => {
      const text = SLIDERS.map((s) => `${s.key}: ${tuning[s.key]},`).join('\n');
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = '복사됨 ✓';
      } catch {
        console.log(text);
        copy.textContent = '콘솔에 출력함';
      }
      setTimeout(() => (copy.textContent = '현재 값 복사 (config.ts 용)'), 1500);
    });
    body.append(copy);
    this.info = document.createElement('div');
    this.info.className = 'info';
    body.append(this.info);
    // 패널 위 터치가 브레이크로 들어가지 않게
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    parent.append(this.el);
  }

  setInfo(text: string): void {
    if (this.info.textContent !== text) this.info.textContent = text;
  }
}
