// 캔버스 버튼: 그릴 때 등록하고, 누를 때 마지막 프레임에 그려진 버튼과 비교
HG.ui = {
  buttons: [],
  pressedId: null,
  pressedT: 0,

  begin() {
    this.buttons.length = 0;
  },

  update(dt) {
    if (this.pressedId) {
      this.pressedT -= dt;
      if (this.pressedT <= 0) this.pressedId = null;
    }
  },

  /**
   * o: { label, sub, color, textColor, disabled, onTap, size, radius }
   */
  button(ctx, id, x, y, w, h, o = {}) {
    const U = HG.U;
    const r = o.radius != null ? o.radius : Math.min(16, h / 2);
    const down = this.pressedId === id;
    const color = o.disabled ? '#9aa3ad' : o.color || '#ff7a2f';
    const dy = down ? 3 : 0;

    // 아랫면 (입체감)
    U.roundRect(ctx, x, y + 4, w, h, r);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    U.roundRect(ctx, x, y + dy, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(20,30,45,0.85)';
    ctx.stroke();
    // 윗면 광택
    ctx.save();
    U.roundRect(ctx, x, y + dy, w, h, r);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, y + dy, w, h * 0.45);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = o.textColor || '#fff';
    const size = o.size || 17;
    if (o.sub) {
      ctx.font = U.font(size, 900);
      ctx.fillText(o.label, x + w / 2, y + dy + h / 2 - size * 0.38, w - 12);
      ctx.font = U.font(Math.round(size * 0.72), 700);
      ctx.fillText(o.sub, x + w / 2, y + dy + h / 2 + size * 0.55, w - 12);
    } else {
      ctx.font = U.font(size, 900);
      ctx.fillText(o.label, x + w / 2, y + dy + h / 2 + 1, w - 12);
    }

    this.buttons.push({ id, x, y, w, h, disabled: !!o.disabled, onTap: o.onTap, silent: !!o.silent });
  },

  // 보이지 않는 터치 영역 (카드 전체 등)
  zone(id, x, y, w, h, onTap, silent = true) {
    this.buttons.push({ id, x, y, w, h, disabled: false, onTap, silent });
  },

  // 위에 그려진 것부터 확인
  hit(x, y) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h + 4) return b;
    }
    return null;
  },

  press(b) {
    this.pressedId = b.id;
    this.pressedT = 0.14;
    if (b.disabled) {
      HG.haptics.impact('LIGHT');
      HG.sfx.play('deny');
      return;
    }
    HG.haptics.impact('LIGHT');
    if (!b.silent) HG.sfx.play('tap');
    if (b.onTap) b.onTap();
  },
};
