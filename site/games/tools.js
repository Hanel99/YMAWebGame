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
    ctx.font = `800 ${Math.round(size)}px ${this.FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  },

  ball(ctx, x, y, radius, color, label) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (!label) return;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    this.text(ctx, label, x, y + radius * 0.04, radius * (label.length > 2 ? 0.6 : 0.8), this.INK);
  },

  box(ctx, x, y, w, h, radius, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }
};
