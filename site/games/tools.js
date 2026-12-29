// 추첨 게임들이 함께 쓰는 도구
window.GAMES = window.GAMES || {};

const GameTools = {
  COLORS: ['#f4b942', '#5fa8d3', '#e8705f', '#79b473', '#b79ad1'],
  INK: '#1d2b3a',
  FONT: "system-ui, 'Malgun Gothic', sans-serif",

  color(i) { return this.COLORS[i % this.COLORS.length]; },

  // 밝은 바탕 위에 그릴 때 쓰는 진한 색
  ink(i) { return ['#1d2b3a', '#6b2c1f', '#24407a', '#5a2a6b', '#0f4a45'][i % 5]; },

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

  // 그림 위에 겹쳐 쓰는 이름표. 길면 줄이고, 화면 밖으로 나가지 않게 당긴다.
  tag(ctx, name, x, y, size, canvasW, isFull = false) {
    const chars = [...name];
    const text = isFull || chars.length <= 6 ? name : chars.slice(0, 5).join('') + '…';
    const half = this.widthOf(ctx, text) * size / 2 + 3;
    const tagX = Math.max(half, Math.min(canvasW - half, x));
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.3;
    ctx.strokeStyle = '#12312e';
    ctx.font = `800 ${size.toFixed(1)}px ${this.FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(text, tagX, y);
    this.text(ctx, text, tagX, y, size, '#fff');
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

  // 관절 두 개로 된 팔다리. 각도는 아래쪽이 0, 앞쪽(오른쪽)이 양수
  limb(ctx, x, y, length, upper, lower) {
    const kneeX = x + Math.sin(upper) * length, kneeY = y + Math.cos(upper) * length;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(kneeX + Math.sin(lower) * length, kneeY + Math.cos(lower) * length);
    ctx.stroke();
  },

  // x: 가운데, ground: 발밑, size: 키, stride: 달리는 동작의 진행 정도
  // pose: 'ready'(출발 전), 'run', 'cheer'(우승), 'stop'
  person(ctx, x, ground, size, color, stride, pose) {
    const isRunning = pose === 'run';
    const swing = isRunning ? Math.sin(stride) : 0;
    const bounce = isRunning ? Math.abs(Math.cos(stride)) * size * 0.06 : 0;
    const lean = isRunning ? size * 0.09 : 0;
    const hipY = ground - size * 0.42 - bounce, neckY = hipY - size * 0.3;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.11);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const side of [1, -1]) {
      const leg = side * swing;
      if (isRunning) this.limb(ctx, x, hipY, size * 0.21, leg * 0.9 + 0.15, leg * 0.9 - 0.35 - Math.max(0, -leg) * 0.9);
      else this.limb(ctx, x, hipY, size * 0.21, side * 0.18, side * 0.18);
      if (isRunning) this.limb(ctx, x + lean, neckY, size * 0.15, -leg * 0.9, -leg * 0.9 + 1.4);
      else if (pose === 'cheer') this.limb(ctx, x, neckY, size * 0.16, side * 2.2, side * 2.8);
      else this.limb(ctx, x, neckY, size * 0.15, side * 0.35, side * 0.2);
    }
    ctx.beginPath();
    ctx.moveTo(x, hipY);
    ctx.lineTo(x + lean, neckY);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + lean * 1.4, neckY - size * 0.13, size * 0.13, 0, Math.PI * 2);
    ctx.fill();
  },

  // 우승자가 폴짝폴짝 뛰는 정도. jump: 키에 대한 높이의 비율, sway: 기우는 각도
  joy(ms) {
    return { jump: Math.abs(Math.sin(ms / 190)) * 0.09, sway: Math.sin(ms / 190) * 0.09 };
  },

  // 위에서 계속 떨어지는 색종이. ms: 뿌리기 시작한 뒤 지난 시간
  confetti(ctx, w, h, ms) {
    if (ms <= 0) return;
    const random = this.random(77);
    for (let i = 0; i < 46; i++) {
      const x = random() * w, delay = random() * 2600, fallMs = 2400 + random() * 1600, phase = random() * 6, size = 5 + random() * 5;
      if (ms < delay) continue;
      const p = ((ms - delay) % fallMs) / fallMs;
      ctx.save();
      ctx.translate(x + Math.sin(p * 7 + phase) * 16, p * (h + 30) - 15);
      ctx.rotate(p * 9 + phase);
      ctx.fillStyle = this.color(i);
      ctx.fillRect(-size / 2, -size * 0.3 * Math.cos(p * 20 + phase), size, size * 0.6 * Math.cos(p * 20 + phase));
      ctx.restore();
    }
  },

  box(ctx, x, y, w, h, radius, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }
};
