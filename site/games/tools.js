// 추첨 게임들이 함께 쓰는 도구
window.GAMES = window.GAMES || {};

const GameTools = {
  COLORS: ['#f4b942', '#5fa8d3', '#e8705f', '#79b473', '#b79ad1'],
  INK: '#1d2b3a',
  FONT: "system-ui, 'Malgun Gothic', sans-serif",

  color(i) { return this.COLORS[i % this.COLORS.length]; },   // 색종이 같은 장식의 색

  // 사람의 색. 사람마다 정해 둔 색 번호가 있어(rounds.js의 colorFor), 어느 게임에서나 채팅의 닉네임과 같은 색이 된다.
  numbers: [],     // 지금 장면의 참가자 순서대로 놓은 색 번호
  setPeople(participants) { this.numbers = participants.map((p, i) => p.color ?? i); },
  hueOf: number => (number * 137.5 + 40) % 360,
  hue(i) { return this.hueOf(this.numbers[i] ?? i); },
  personColor(i) { return `hsl(${this.hue(i)} 80% 62%)`; },

  // ---------- 당첨자가 여럿인 판 ----------
  // game = { participants, winner, more, winnerCount, ... }: winner는 첫 당첨자, more는 나머지 당첨자들의 참가자 번호
  goalOf: ({ winnerCount, participants }) => Math.max(1, Math.min(winnerCount || 1, participants.length)),   // 이번 판에서 뽑는 사람 수
  winnersOf: ({ winner, more }) => winner === undefined ? [] : [winner, ...(more || [])],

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

  // 닉네임을 상자 안에 들어가는 가장 큰 크기로 쓴다. 한 줄이 기본이고, 긴 닉네임이 너무 작아질 때만 두 줄로 나눈다.
  name(ctx, name, x, y, maxW, maxH, color, maxSize = 40) {
    const fit = parts => ({ parts, size: Math.min(maxSize, maxH / parts.length / 1.15, maxW / Math.max(...parts.map(part => this.widthOf(ctx, part)))) });
    let best = fit([name]);
    if (this.widthOf(ctx, name) > this.SPLIT_EM) {
      const half = fit(this.halves(ctx, name));
      if (half.size > best.size * 1.25) best = half;
    }
    best.parts.forEach((part, i) => {
      this.text(ctx, part, x, y + (i - (best.parts.length - 1) / 2) * best.size * 1.15, best.size, color);
    });
  },
  SPLIT_EM: 5,   // 이보다 넓은(한글 여섯 자쯤) 닉네임만 두 줄로 나눈다

  // 두 줄의 너비가 가장 비슷해지는 곳에서 나눈다. 띄어쓰기가 있으면 거기서 나눈다.
  halves(ctx, name) {
    const chars = [...name], spaces = chars.flatMap((c, i) => c === ' ' && i > 0 && i < chars.length - 1 ? [i] : []);
    const cuts = spaces.length ? spaces : chars.slice(1).map((_, i) => i + 1);
    let best = null;
    for (const cut of cuts) {
      const parts = [chars.slice(0, cut).join('').trim(), chars.slice(cut).join('').trim()];
      const width = Math.max(...parts.map(part => this.widthOf(ctx, part)));
      if (!best || width < best.width) best = { parts, width };
    }
    return best.parts;
  },

  // 그림 위에 겹쳐 쓰는 이름표. 길면 줄이고, 화면 밖으로 나가지 않게 당긴다(canvasW가 Infinity면 당기지 않는다). outline: 글자 크기에 대한 테두리 두께. 큰 글자는 얇게 한다
  tag(ctx, name, x, y, size, canvasW, isFull = false, outline = 0.3) {
    const chars = [...name];
    const text = isFull || chars.length <= 6 ? name : chars.slice(0, 5).join('') + '…';
    const half = this.widthOf(ctx, text) * size / 2 + 3;
    const tagX = canvasW === Infinity ? x : Math.max(half, Math.min(canvasW - half, x));
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * outline;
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

  isXmas: false,   // 크리스마스 분위기로 그리는 중인지. drawScene이 켜고 끈다
  get hatRoom() { return this.isXmas ? 0.16 : 0; },   // 머리 위의 이름표가 모자를 가리지 않게 더 올리는 정도(키에 대한 비율)

  // 한 장면을 그린다. isXmas면 기본 게임에도 눈, 산타 모자, 당첨자의 선물 상자를 더한다. (크리스마스 게임은 원래 그 모습이다)
  drawScene(scene, type, isXmas, ctx, w, h, ...rest) {
    if (GAMES[type] && !scene.isPicker) Sfx.cue('start', rest[0]);
    this.isXmas = Boolean(isXmas) && !GAMES[type]?.isXmas;
    try {
      const head = scene.draw(ctx, w, h, ...rest);
      if (this.isXmas) Xmas.flakes(ctx, w, h, performance.now(), 45);
      return head;
    } finally {
      this.isXmas = false;
    }
  },

  // x: 가운데, ground: 발밑, size: 키, stride: 달리는 동작의 진행 정도
  // pose: 'ready'(출발 전), 'run', 'cheer'(우승), 'stop'
  // outline: 테두리 두께. 같은 모습을 조금 두껍게 먼저 그려 테두리로 남긴다
  person(ctx, x, ground, size, color, stride, pose, outline = 0, frontArm) {
    if (outline > 0) this.figure(ctx, x, ground, size, this.INK, stride, pose, outline, frontArm);
    this.figure(ctx, x, ground, size, color, stride, pose, 0, frontArm);
    if (!this.isXmas) return;
    ctx.save();
    ctx.translate(x, ground);
    Xmas.hat(ctx, size, pose === 'run' ? stride : null);
    ctx.restore();
  },

  figure(ctx, x, ground, size, color, stride, pose, extra, frontArm) {
    const isRunning = pose === 'run';
    const swing = isRunning ? Math.sin(stride) : 0;
    const bounce = isRunning ? Math.abs(Math.cos(stride)) * size * 0.06 : 0;
    const lean = isRunning ? size * 0.09 : 0;
    const hipY = ground - size * 0.42 - bounce, neckY = hipY - size * 0.3;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.11) + extra * 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const side of [1, -1]) {
      const leg = side * swing;
      if (isRunning) this.limb(ctx, x, hipY, size * 0.21, leg * 0.9 + 0.15, leg * 0.9 - 0.35 - Math.max(0, -leg) * 0.9);
      else this.limb(ctx, x, hipY, size * 0.21, side * 0.18, side * 0.18);
      if (side === 1 && frontArm) this.limb(ctx, x + lean, neckY, frontArm.length * size, frontArm.upper, frontArm.lower);
      else if (isRunning) this.limb(ctx, x + lean, neckY, size * 0.15, -leg * 0.9, -leg * 0.9 + 1.4);
      else if (pose === 'cheer') this.limb(ctx, x, neckY + size * 0.05, size * 0.19, side * 1.75, side * 2.75);
      else this.limb(ctx, x, neckY, size * 0.15, side * 0.35, side * 0.2);
    }
    ctx.beginPath();
    ctx.moveTo(x, hipY);
    ctx.lineTo(x + lean, neckY);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + lean * 1.4, neckY - size * 0.13, size * 0.13 + extra, 0, Math.PI * 2);
    ctx.fill();
  },

  // 'cheer'로 크게 그린 사람의 웃는 얼굴. 발밑이 (0, 0)이다
  smile(ctx, size) {
    const y = -size * 0.85, r = size * 0.13;
    ctx.fillStyle = ctx.strokeStyle = this.INK;
    ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.lineCap = 'round';
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.arc(side * r * 0.42, y - r * 0.05, r * 0.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, y + r * 0.15, r * 0.45, 0, Math.PI);
    ctx.closePath();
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

  // 양쪽 아래에서 터져 오르는 폭죽. ms: 터진 뒤 지난 시간
  popper(ctx, w, h, ms, sound = 'win') {
    Sfx.cue(sound, ms);
    const LAST = 2600;
    if (ms <= 0 || ms >= LAST) return;
    const random = this.random(91), t = ms / 1000;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (LAST - ms) / 600);
    for (let i = 0; i < 90; i++) {
      const side = i % 2 ? 1 : -1, speed = 0.1 + random() * 0.75, up = 0.85 + random() * 0.95, size = 6 + random() * 7, spin = random() * 6;
      const x = w / 2 + side * (w / 2 - speed * w * (1 - Math.exp(-1.6 * t)) / 1.1), y = h * (0.98 - up * t + 0.85 * t * t);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin + t * 7);
      ctx.fillStyle = this.color(i >> 1);
      ctx.fillRect(-size / 2, -size * 0.3, size, size * 0.6 * Math.cos(t * 12 + spin));
      ctx.restore();
    }
    ctx.restore();
  },

  // ---------- 당첨자 발표 (여러 게임 공통) ----------
  // 당첨자가 있던 자리(from)에서 가운데로 나오며 커지고, 폴짝폴짝 뛰며 좋아한다.
  //   area: { left, top, width, height } 그릴 영역, zoom: 나온 정도(0~1), ms: 좋아하기 시작한 뒤 지난 시간
  //   shade: 뒤를 어둡게 하는 정도, carry(size): 머리 위에 든 것을 그린다. 발밑이 (0, 0)이다
  // 말풍선을 달 머리 위 자리 { x, y }를 돌려준다. 게임의 draw는 이것을 그대로 돌려주면 된다.
  hero(ctx, area, { name, color, from, ...rest }) { return this.heroes(ctx, area, { people: [{ name, color, from }], ...rest })[0]; },

  // 당첨자가 여럿이면 옆으로 나란히 선다. people: [{ name, color, from }], carry(size, i). 머리 위 자리를 사람 순서대로 돌려준다.
  heroes(ctx, area, { people, zoom, ms, shade = 0.6, carry = null }) {
    const { left, top, width, height } = area, count = people.length, cell = width / count;
    if (this.isXmas) carry ||= big => Xmas.gift(ctx, 0, -big * 1.27, big * 0.36);
    const mix = (a, b) => a + (b - a) * zoom;
    ctx.globalAlpha = shade * zoom;
    ctx.fillStyle = '#10202b';
    ctx.fillRect(left, top, width, height);
    ctx.globalAlpha = 1;
    const heads = people.map(({ name, color, from }, i) => {
      const { jump, sway } = this.joy(ms > 0 ? ms + i * 140 : ms);
      const size = mix(from.size, count === 1 ? Math.min(height * 0.46, width * 0.55) : Math.min(height * 0.42, cell * 1.05));
      const x = mix(from.x, left + cell * (i + 0.5)), ground = mix(from.ground, top + height * 0.84);
      ctx.beginPath();
      ctx.ellipse(x, ground, count === 1 ? size * 0.5 : Math.min(size * 0.5, cell * 0.44), size * 0.12, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = this.INK;
      ctx.stroke();
      ctx.save();
      ctx.translate(x, ground - jump * size);
      ctx.rotate(sway);
      this.person(ctx, 0, 0, size, color, 0, ms > 0 ? 'cheer' : 'ready', Math.max(1.5, size * 0.018));
      if (ms > 0) this.smile(ctx, size);
      carry?.(size, i);
      ctx.restore();
      return { x, y: ground - size * (carry ? 1.5 : 1.1) };
    });
    people.forEach(({ name, from }, i) => {
      // 여럿이면 칸이 좁으므로, 긴 닉네임은 두 줄로 나눈다.
      const sizeOf = lines => Math.min(34, height * 0.085 / Math.max(1, lines.length * 0.7), (cell - (count === 1 ? 16 : 6)) / Math.max(...lines.map(line => this.widthOf(ctx, line))));
      let lines = [name];
      if (count > 1 && this.widthOf(ctx, name) > this.SPLIT_EM && sizeOf(this.halves(ctx, name)) > sizeOf(lines) * 1.2) lines = this.halves(ctx, name);
      const nameSize = sizeOf(lines), size = mix(Math.min(14, nameSize), nameSize), y = mix(from.ground + from.size * 0.3, top + height * 0.935);
      lines.forEach((line, k) => this.tag(ctx, line, heads[i].x, y + (k - (lines.length - 1) / 2) * size * 1.1, size, left + width, true));
    });
    this.confetti(ctx, left + width, height, ms - 400);
    this.popper(ctx, left + width, height, ms);
    return heads;
  },

  // 흔들리며 빛나다가(burst까지) 빛이 터지고, 빛이 잦아들며(end까지) 안의 것이 드러난다.
  //   (x, y), size: 물건의 가운데와 너비,  item(isOpen, moveTo): 물건을 그린다. moveTo()를 부르면 (0, 0)이 흔들리는 물건의 가운데가 된다
  burst(ctx, w, h, ms, { x, y, size, burst, end, item }) {
    const clamp = v => Math.max(0, Math.min(1, v)), smooth = v => v * v * (3 - 2 * v);
    const far = Math.hypot(w, h) / 2, charge = clamp(ms / burst), isOpen = ms >= burst;
    Sfx.cue('open', ms - burst);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    if (isOpen) this.rays(ctx, x, y, far, ms / 2600, 0.55);
    else {
      this.rays(ctx, x, y, far * charge, ms / 900, 0.6 * charge);
      this.light(ctx, x, y, size * (0.7 + 1.1 * charge), 0.3, 0.9 * charge);
    }
    // 점점 세게 흔들리다가, 터진 뒤에는 살짝 커졌다 제자리로 돌아온다.
    const shake = isOpen ? 0 : charge * charge;
    const pop = isOpen ? 1 + 0.18 * (1 - smooth(clamp((ms - burst) / 900))) : 1 + 0.08 * charge;
    ctx.save();
    item(isOpen, () => {
      ctx.translate(x + Math.sin(ms / 17) * size * 0.05 * shake, y + Math.sin(ms / 13) * size * 0.03 * shake);
      ctx.rotate(Math.sin(ms / 23) * 0.13 * shake);
      ctx.scale(pop, pop);
    });
    ctx.restore();
    if (isOpen) {
      // 화면을 가득 채운 빛이 가운데로 줄어든다.
      const p = clamp((ms - burst) / (end - burst));
      this.light(ctx, x, y, far * 2.4 * (1 - p) ** 1.6, 0.55, clamp((1 - p) / 0.45));
    } else {
      this.light(ctx, x, y, size * 0.9 * charge, 0.1, 0.75 * charge * charge);
    }
    ctx.restore();
  },

  // 가운데가 가장 밝은 둥근 빛. core: 완전히 덮는 안쪽의 비율
  light(ctx, x, y, radius, core, alpha) {
    if (radius <= 0 || alpha <= 0) return;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, '#fffdf2');
    glow.addColorStop(core, '#fff3c4');
    glow.addColorStop(1, '#ffd36b00');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  },

  // 뒤에서 천천히 도는 빛줄기
  rays(ctx, x, y, radius, turn, alpha) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, '#ffd36b');
    glow.addColorStop(1, '#ffd36b00');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = glow;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const angle = turn + i * Math.PI / 6;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle - 0.12) * radius, y + Math.sin(angle - 0.12) * radius);
      ctx.lineTo(x + Math.cos(angle + 0.12) * radius, y + Math.sin(angle + 0.12) * radius);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  },

  // ---------- 말풍선 ----------
  // 띄어쓰기에서 줄을 바꾸고, 한 줄보다 긴 낱말만 글자에서 자른다. limit: 글자 크기를 1로 본 너비
  wrap(ctx, text, limit) {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const joined = line ? line + ' ' + word : word;
      if (this.widthOf(ctx, joined) <= limit) { line = joined; continue; }
      if (line) lines.push(line);
      line = '';
      for (const c of word) {
        if (line && this.widthOf(ctx, line + c) > limit) { lines.push(line); line = ''; }
        line += c;
      }
    }
    if (line) lines.push(line);
    return lines;
  },

  // 여러 사람의 말풍선을 겹치지 않게 한꺼번에 그린다. items: [{ head: 머리 위 자리, text: 할 말(null이면 쓰는 중이라 점 세 개가 움직인다), ms: 말풍선이 바뀐 뒤 지난 시간 }]
  bubbles(ctx, w, h, items) {
    if (!items.length) return;
    // 자리는 글이나 머리 위치가 바뀔 때만 다시 정한다.
    const key = [w, h, ...items.flatMap(({ head, text }) => [Math.round(head.x), Math.round(head.y), text ?? '\0'])].join('\n');
    if (this.bubbleKey !== key) [this.bubbleKey, this.bubbleBoxes] = [key, this.placeBubbles(ctx, w, h, items)];
    // 위층 말풍선의 꼬리가 아래층 말풍선 뒤로 지나가게 위층부터 그린다.
    const order = items.map((_, i) => i).sort((a, b) => this.bubbleBoxes[b].level - this.bubbleBoxes[a].level);
    items.forEach(({ text, ms }, i) => { if (text !== null) Sfx.cue('bubble', ms, 'bubble' + i); });
    for (const i of order) this.drawBubble(ctx, this.bubbleBoxes[i], items[i].text, items[i].ms);
  },

  // 말풍선 자리를 정한다. 모두 옆으로 나란히 놓거나, 한 사람씩 번갈아 위아래 두 층으로 놓아 보고 글자가 가장 커지는 쪽을 고른다.
  // 그래도 글자가 작으면 머리를 조금 가리며 내려온다.
  placeBubbles(ctx, w, h, items) {
    const order = items.map((_, i) => i).sort((a, b) => items[a].head.x - items[b].head.x);
    const plans = items.length > 1 ? [() => 0, rank => rank % 2, rank => 1 - rank % 2] : [() => 0];
    // 캐릭터는 옆 사람과의 간격만 하므로, 간격의 1/5이면 머리 윗부분만 가린다.
    const spacing = Math.min(w, ...order.slice(1).map((i, rank) => items[i].head.x - items[order[rank]].head.x)), most = Math.min(h * 0.1, spacing * 0.2);
    let best = null;
    for (const cover of [0, most / 2, most]) {
      for (const levelOf of plans) {
        const levels = [];
        order.forEach((i, rank) => { levels[i] = levelOf(rank); });
        for (let size = 23; size > (best?.size ?? 0); size--) {
          const boxes = this.fitBubbles(ctx, w, items, levels, size, cover, size <= 7);
          if (boxes) { best = { size, boxes }; break; }
        }
      }
      if (best.size >= 15) break;
    }
    return best.boxes;
  },

  // 글자 크기가 size일 때의 말풍선들. 자리가 모자라면 null(isForced면 넘치더라도 돌려준다)
  fitBubbles(ctx, w, items, levels, size, cover, isForced) {
    const GAP = 3, many = items.length > 1, pad = many ? Math.min(14, size * 0.6) : 14, tail = many ? 10 : 14;
    const boxes = items.map(({ head, text }, i) => {
      // 같은 층의 옆 사람과는 가운데에서 나누고, 아래층은 위층의 꼬리가 지나갈 틈을 비워 둔다.
      let left = 4, right = w - 4;
      items.forEach((other, k) => {
        if (k === i || levels[k] < levels[i]) return;
        const edge = levels[k] === levels[i] ? (head.x + other.head.x) / 2 : other.head.x, gap = levels[k] === levels[i] ? GAP : 9;
        if (other.head.x < head.x) left = Math.max(left, edge + gap);
        else right = Math.min(right, edge - gap);
      });
      const room = Math.min(right - left, 460), lines = text === null ? [] : this.wrap(ctx, text, (room - pad * 2) / size);
      const textW = text === null ? 44 : Math.max(...lines.map(line => this.widthOf(ctx, line))) * size;
      const boxW = Math.min(room, Math.max(many ? 44 : 64, textW + pad * 2)), boxH = text === null ? (many ? 32 : 40) : lines.length * size * 1.3 + pad * 1.4;
      return { x: Math.max(left, Math.min(right - boxW, head.x - boxW / 2)), boxW, boxH, lines, size, pad, level: levels[i], tipX: head.x, tipY: head.y + cover, isTight: textW + pad * 2 > room + 1 };
    });
    // 아래층이 가장 높은 것 위에 위층을 놓는다.
    const base = Math.min(...boxes.map(box => box.tipY)) - tail, lower = boxes.filter(box => !box.level);
    const upperBottom = base - Math.max(0, ...lower.map(box => box.boxH)) - 6;
    for (const box of boxes) {
      box.bottom = box.level ? upperBottom : box.tipY - tail;
      box.y = box.bottom - box.boxH;
    }
    if (!isForced && boxes.some(box => box.y < 4 || box.isTight)) return null;
    for (const box of boxes) {
      if (box.y >= 4) continue;
      box.y = 4;
      box.bottom = 4 + box.boxH;
      box.tipY = Math.max(box.tipY, box.bottom + tail);
    }
    return boxes;
  },

  drawBubble(ctx, { x, y, boxW, boxH, bottom, tipX, tipY, lines, size, pad }, text, ms) {
    // 머리에서 톡 튀어나온다.
    const p = Math.min(1, ms / 220), pop = p < 1 ? 0.4 + 0.6 * Math.sin(p * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1;
    const half = Math.min(10, boxW * 0.14), root = Math.max(x + half + 6, Math.min(x + boxW - half - 6, tipX));
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.scale(pop, pop);
    ctx.translate(-tipX, -tipY);
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, Math.min(18, boxH / 2, boxW / 4));
    ctx.moveTo(root - half, bottom - 1);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(root + half, bottom - 1);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = this.INK;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.fillRect(root - half + 1, bottom - 4, half * 2 - 2, 5);
    if (text === null) {
      for (let i = 0; i < 3; i++) this.ball(ctx, x + boxW / 2 + (i - 1) * boxW * 0.25, y + boxH / 2 - Math.max(0, Math.sin(ms / 170 - i * 0.9)) * boxH * 0.17, boxH * 0.125, this.INK);
    } else {
      // 말하는 것처럼 한 글자씩 나온다. 길면 더 빨라져서 0.5초 안에 다 나온다.
      const total = lines.reduce((sum, line) => sum + [...line].length, 0);
      let left = Math.floor(ms / Math.min(40, 500 / total));
      ctx.fillStyle = this.INK;
      ctx.font = `800 ${size}px ${this.FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      lines.forEach((line, i) => {
        const chars = [...line];
        ctx.fillText(chars.slice(0, Math.max(0, left)).join(''), x + (boxW - this.widthOf(ctx, line) * size) / 2, y + pad * 0.7 + size * 1.3 * (i + 0.5));
        left -= chars.length;
      });
    }
    ctx.restore();
  },

  // ---------- 출발 신호 (자리를 잡고 나서 시작하는 게임 공통) ----------
  COUNTDOWN: ['3', '2', '1', 'Start!'],
  COUNT_MS: 500,       // 하나를 보여 주는 시간
  COUNTDOWN_MS: 2000,  // 모두 보여 주는 시간. 이만큼 지나면 게임을 시작한다

  // 글자마다 크게 나타났다가 제 크기로 줄어들며 자리를 잡는다. (left, top, w, h): 가운데를 맞출 영역, ms: 신호가 시작된 뒤 지난 시간
  countdown(ctx, left, top, w, h, ms) {
    if (ms < 0 || ms >= this.COUNTDOWN_MS) { Sfx.countdown(-1); return; }
    const at = ms / this.COUNT_MS, index = Math.floor(at), text = this.COUNTDOWN[index];
    if (ms > 0) Sfx.countdown(index, index === this.COUNTDOWN.length - 1);
    const p = Math.min(1, (at - index) / 0.35), pop = 1 + 0.7 * (1 - p) ** 2;
    const full = Math.min(h * 0.4, w * 0.8 / this.widthOf(ctx, text));
    ctx.globalAlpha = 0.3 + 0.7 * p;
    this.tag(ctx, text, left + w / 2, top + h / 2, full * pop, Infinity, true, 0.1);
    ctx.globalAlpha = 1;
  },

  box(ctx, x, y, w, h, radius, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }
};
