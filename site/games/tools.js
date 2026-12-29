// 추첨 게임들이 함께 쓰는 도구
window.GAMES = window.GAMES || {};

const GameTools = {
  COLORS: ['#f4b942', '#5fa8d3', '#e8705f', '#79b473', '#b79ad1'],
  INK: '#1d2b3a',
  FONT: "system-ui, 'Malgun Gothic', sans-serif",

  color(i) { return this.COLORS[i % this.COLORS.length]; },

  // 같은 seed면 어느 기기에서나 같은 순서로 0 이상 1 미만의 값을 돌려주는 함수를 만든다.
  random(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  text(ctx, text, x, y, size, color) {
    ctx.fillStyle = color;
    ctx.font = `800 ${size.toFixed(1)}px ${this.FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  },

  // 닉네임을 상자 안에 가장 크게 들어가도록 최대 세 줄로 나눠 쓴다.
  name(ctx, name, x, y, maxW, maxH, color, maxSize = 40) {
    let best = null;
    const chars = [...name];
    for (let lines = 1; lines <= Math.min(3, chars.length); lines++) {
      const perLine = Math.ceil(chars.length / lines);
      const parts = [];
      for (let i = 0; i < chars.length; i += perLine) parts.push(chars.slice(i, i + perLine).join('').trim());
      const size = Math.min(maxSize, maxH / parts.length / 1.15, maxW / Math.max(...parts.map(part => this.widthOf(ctx, part))));
      if (!best || size > best.size * 1.05) best = { parts, size };
    }
    best.parts.forEach((part, i) => {
      this.text(ctx, part, x, y + (i - (best.parts.length - 1) / 2) * best.size * 1.15, best.size, color);
    });
  },

  // 글자 크기 1px당 너비. 매 프레임 쓰이므로 기억해 둔다.
  widths: new Map(),
  widthOf(ctx, text) {
    if (!this.widths.has(text)) {
      ctx.font = `800 100px ${this.FONT}`;
      this.widths.set(text, Math.max(0.1, ctx.measureText(text).width / 100));
    }
    return this.widths.get(text);
  },

  ball(ctx, x, y, radius, color, label) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (label) this.name(ctx, label, x, y, radius * 1.65, radius * 1.2, this.INK, radius * 0.9);
  },

  box(ctx, x, y, w, h, radius, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }
};
