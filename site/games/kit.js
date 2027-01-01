// 여러 명이 겨루다 한 명이 남는 게임들(범퍼카, 눈싸움, 무궁화 꽃, 줄다리기, 폭탄 돌리기, 가위바위보, 낚시)이 함께 쓰는 도구
//
// 이 게임들은 누구인지 모르는 "자리"끼리 승부를 먼저 정하고(plan), 이긴 자리에 당첨자를 앉힌다.
// 그래서 plan은 인원과 seed로만 정해지고, 당첨자를 몰라도 게임의 길이를 알 수 있다.
const GameKit = {
  INTRO_MS: 1500,     // 참가자 순서로 서 있다가 제 자리로 가는 시간
  LEAD_MS: 500,       // 출발 신호가 없는 게임이 시작하기 전에 잠깐 뜸을 들이는 시간
  get START_MS() { return this.INTRO_MS + GameTools.COUNTDOWN_MS; },   // 자리를 잡고 3 2 1 Start!까지 끝나는 때
  OUTRO_MS: 1100,     // 승부가 난 뒤 공개할 때까지의 시간
  REVEAL_MS: 2400,
  SLOW_MS: 1200,      // 싸움 게임의 마지막 이만큼은 느리게 보여 준다
  SLOW_RATE: 0.45,

  clamp: v => Math.max(0, Math.min(1, v)),
  smooth(v) { const p = GameKit.clamp(v); return p * p * (3 - 2 * p); },
  mix: (a, b, v) => a + (b - a) * v,
  color: i => GameTools.personColor(i),

  // 받은 값(인원, seed, 뽑는 사람 수)이 같으면 다시 계산하지 않는다. 길이를 매 프레임 물어보기 때문이다.
  memo(make) {
    const saved = new Map();
    return (...args) => {
      const key = args.join('/');
      if (!saved.has(key)) {
        if (saved.size >= 6) saved.delete(saved.keys().next().value);
        saved.set(key, make(...args));
      }
      return saved.get(key);
    };
  },

  shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  },

  // personAt[자리] = 참가자 번호. 시작 전(당첨자가 없을 때)에는 참가자 순서 그대로다.
  // 당첨자가 여럿이면 winner와 winnerSeat에 같은 길이의 목록을 넣는다.
  seat(count, seed, winner, winnerSeat) {
    const personAt = Array.from({ length: count }, (_, i) => i), winners = [winner ?? []].flat(), seats = [winnerSeat].flat();
    if (!winners.length) return personAt;
    this.shuffle(personAt, GameTools.random(seed ^ 0x3c6ef372));
    winners.forEach((person, i) => {
      const seat = personAt.indexOf(person);
      [personAt[seat], personAt[seats[i]]] = [personAt[seats[i]], personAt[seat]];
    });
    return personAt;
  },

  // 참가자 순서를 되도록 그대로 두고, 당첨자들만 이긴 자리에 있던 사람과 바꾼다. 둥글게 도는 게임에서 여럿을 뽑을 때 쓴다.
  swapIn(count, winners, winnerSeats) {
    const personAt = Array.from({ length: count }, (_, i) => i), outside = winners.filter(person => !winnerSeats.includes(person));
    const free = winnerSeats.filter(seat => !winners.includes(seat));
    outside.forEach((person, i) => { [personAt[person], personAt[free[i]]] = [personAt[free[i]], personAt[person]]; });
    return personAt;
  },

  // n명이 w x h 넓이에 고르게 선 자리. gap은 옆 사람과의 거리
  grid(i, n, w, h, ratio = 1) {
    const cols = Math.min(n, Math.max(1, Math.round(Math.sqrt(n * w / h / ratio)))), rows = Math.ceil(n / cols), row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols;
    return { x: (i % cols + 0.5 + (cols - inRow) / 2) / cols * w, y: (row + 0.5) / rows * h, w: w / cols, h: h / rows };
  },

  // 한 명씩 떨어지는 싸움(sim)을 여러 번 해 보고 길이가 알맞은 판을 고른다. sim은 { time, winner, step() }
  pickSim(create, count, seed, step, [min, max]) {
    const random = GameTools.random(seed ^ 0x1b873593);
    let best = null;
    for (let i = 0; i < 6; i++) {
      const simSeed = Math.floor(random() * 4294967296), sim = create(count, simSeed);
      let steps = 0;
      while (sim.winner === null) { sim.step(); steps++; }
      const seconds = steps * step, penalty = count < 2 ? 0 : Math.max(0, min - seconds, seconds - max);
      if (!best || penalty < best.penalty) best = { simSeed, steps, winner: sim.winner, penalty };
      if (penalty === 0) break;
    }
    return best;
  },
  // 싸움이 finish(ms)만큼 걸릴 때, 끝을 느리게 보여 주면 걸리는 시간
  slowLength(finish) {
    const slow = Math.min(finish, this.SLOW_MS);
    return finish - slow + slow / this.SLOW_RATE;
  },
  // 보여 주기 시작한 뒤 ms가 지났을 때 싸움에서 흐른 시간
  slowTime(ms, finish) {
    const slow = Math.min(finish, this.SLOW_MS), t = ms - (finish - slow);
    return t <= 0 ? Math.max(0, ms) : finish - slow + t * this.SLOW_RATE;
  },

  // 모서리가 둥근 게임 화면 안에만 그린다.
  frame(ctx, w, h, color, draw) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 10);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    const result = draw();
    ctx.restore();
    ctx.globalAlpha = 1;
    return result;
  },

  // 왼쪽 위의 짧은 안내
  badge(ctx, text, x = 8, y = 8) {
    const width = GameTools.widthOf(ctx, text) * 14 + 20;
    GameTools.box(ctx, x, y, width, 28, 8, '#0b1f1dcc');
    GameTools.text(ctx, text, x + width / 2, y + 14.5, 14, '#fff');
  },

  // 오른쪽 위의 순위표. 등수를 보여 주는 게임은 모두 이것을 쓴다. 아래쪽 끝의 y를 돌려준다.
  //   list: 1등부터 [{ name, color, score, bar, fill, glow }]. score는 오른쪽에 쓸 글자, bar는 0~1로 차오르는 막대, fill과 glow는 줄의 바탕색과 번지는 빛. 이름과 색 말고는 없어도 된다
  //   total: 순위에 들 수 있는 사람 수. 아직 순위에 없는 줄은 '-'로 비워 둔다. rows: 보여 줄 줄 수, goal: 금색으로 쓸 당첨권
  rankingW(w) { return Math.max(110, Math.min(190, w * 0.27)); },
  rankingColumn(ctx, w, h) {
    const panelW = this.rankingW(w), panelX = w - panelW - 8;
    GameTools.box(ctx, panelX, 4, panelW, h - 8, 8, '#122c31');
    return { playW: panelX - 6, panelX, panelW };
  },
  ranking(ctx, w, h, list, { total = list.length, rows = h >= 420 ? 5 : 3, goal = 1, title = '순위', titleSize = 13, titleColor = '#ffd36b', rowH = Math.max(18, Math.min(28, h * 0.04)), right = 8, y = 8, alpha = 1 } = {}) {
    const boxW = this.rankingW(w), x = w - boxW - right, count = Math.min(rows, total), titleH = titleSize * 1.5 + 4, boxH = titleH + rowH * count + 5, font = Math.min(14, rowH * 0.62);
    if (alpha <= 0) return y + boxH;
    // 좁은 화면에서는 이름이 더 보이게 단위를 뺀다.
    if (boxW < 140) list = list.map(one => typeof one.score === 'string' ? { ...one, score: one.score.replace(/(cm|개)$/, '') } : one);
    ctx.globalAlpha = alpha;
    GameTools.box(ctx, x, y, boxW, boxH, 8, '#0b1f1dd8');
    GameTools.name(ctx, title, x + boxW / 2, y + titleH / 2 + 1, boxW - 12, titleH, titleColor, titleSize);
    const podium = [
      { fill: '#ffcf54', rankScale: 1.85, textScale: 1.15 },
      { fill: '#d6ab55', rankScale: 1.38, textScale: 1.05 },
      { fill: '#b59355', rankScale: 1, textScale: 1 }
    ];
    const rankInk = '#281d0b', nameX = x + 33, scoreRight = x + boxW - 6;
    const scoreWidth = one => one?.score === undefined ? 0 : GameTools.widthOf(ctx, String(one.score));
    const scoreW = Math.max(0, ...list.slice(0, count).map((one, i) => scoreWidth(one) * font * 0.9 * (podium[i]?.textScale ?? 1)));
    const nameW = scoreRight - nameX - (scoreW && scoreW + 5);
    for (let i = 0; i < count; i++) {
      const top = y + titleH + rowH * i, cy = top + rowH / 2, one = list[i], isIn = i < goal;
      const rank = one ? podium[i] : undefined;
      const fill = one?.fill || rank?.fill;
      const useDarkText = rank && !one.fill;
      if (fill) {
        ctx.save();
        if (one?.glow) { ctx.shadowColor = '#ffe27a70'; ctx.shadowBlur = one.glow; }
        GameTools.box(ctx, x + 3, top + 1, boxW - 6, rowH - 2, 5, fill);
        ctx.restore();
      }
      // 점령자나 당첨자의 기존 배경은 살리고, 등수 부분에만 상위 3등 색을 쓴다.
      if (rank && one.fill) GameTools.box(ctx, x + 4, top + 2, 18, rowH - 4, 4, rank.fill);
      if (one?.bar > 0.03) GameTools.box(ctx, nameX, top + rowH - 4, (scoreRight - nameX) * Math.min(1, one.bar), 2, 1, one.color);
      const rankSize = Math.min(rowH * 0.9, font * 0.9 * (rank?.rankScale ?? 1));
      GameTools.text(ctx, String(i + 1), x + 13, cy, rankSize, rank ? rankInk : isIn ? '#ffd36b' : '#a9cdc8');
      if (!one) { GameTools.text(ctx, '-', nameX + nameW / 2, cy, font, '#6c827e'); continue; }
      GameTools.ball(ctx, x + 25, cy, Math.min(4.5, rowH * 0.2), one.color);
      // 긴 닉네임은 너무 작아지지 않게 줄여 쓴다.
      const textSize = font * (rank?.textScale ?? 1);
      let name = one.name;
      for (let chars = [...name]; GameTools.widthOf(ctx, name) * textSize * 0.75 > nameW && chars.length > 1;) { chars = chars.slice(0, -1); name = chars.join('') + '…'; }
      const size = Math.min(textSize, nameW / GameTools.widthOf(ctx, name));
      GameTools.text(ctx, name, nameX + GameTools.widthOf(ctx, name) * size / 2, cy, size, useDarkText ? rankInk : isIn ? '#ffd36b' : '#fff');
      if (one.score !== undefined) GameTools.text(ctx, String(one.score), scoreRight - scoreWidth(one) * textSize * 0.45, cy, textSize * 0.9, useDarkText ? rankInk : isIn ? '#ffd36b' : '#cfe3ee');
    }
    // 당첨권과 나머지를 가르는 선
    if (goal > 1 && goal < count) { ctx.fillStyle = '#ffd36b'; ctx.fillRect(x + 6, y + titleH + rowH * goal - 1, boxW - 12, 2); }
    ctx.globalAlpha = 1;
    return y + boxH;
  },

  // 오른쪽 위의 기록: 누가 누구를 떨어뜨렸는지. list는 새것부터 { by, who, at }, 이름은 nameOf(자리)로 찾는다. by가 -1이면 other를 쓴다
  feed(ctx, w, h, list, now, nameOf, other) {
    const rows = h >= 420 ? 5 : 3, rowH = 22, boxW = Math.min(210, w * 0.4), x = w - boxW - 8, nameW = (boxW - 28) / 2;
    list.slice(0, rows).forEach(({ by, who, at }, i) => {
      const y = 8 + rowH * i, isNew = now - at < 1;
      ctx.globalAlpha = 1 - i * 0.13;
      GameTools.box(ctx, x, y, boxW, rowH - 2, 5, isNew ? '#a3341fe0' : '#0b1f1dcc');
      GameTools.name(ctx, by < 0 ? other : nameOf(by), x + 6 + nameW / 2, y + rowH / 2 - 0.5, nameW, rowH - 5, by < 0 ? '#c3d3d0' : '#ffd36b', 12);
      GameTools.text(ctx, '▶', x + boxW / 2, y + rowH / 2 - 0.5, 9, '#fff');
      GameTools.name(ctx, nameOf(who), x + boxW - 6 - nameW / 2, y + rowH / 2 - 0.5, nameW, rowH - 5, '#fff', 12);
    });
    ctx.globalAlpha = 1;
  },

  // 톡 튀어나오는 큰 글자. ms: 나온 뒤 지난 시간, last: 보여 주는 시간
  pop(ctx, w, y, text, size, ms, last = Infinity) {
    if (ms < 0 || ms > last) return;
    const p = this.clamp(ms / 260), fit = Math.min(size, w * 0.94 / GameTools.widthOf(ctx, text));
    ctx.globalAlpha = p * this.clamp((last - ms) / 200);
    GameTools.tag(ctx, text, w / 2, y, fit * (0.5 + 0.5 * Math.sin(p * Math.PI * 0.62) / Math.sin(Math.PI * 0.62)), w, true, 0.1);
    ctx.globalAlpha = 1;
  },

  // 당첨자가 가운데로 나오기 시작했는지. 그때부터는 게임이 당첨자를 따로 그리지 않는다.
  isOut: (isRevealed, revealedMs) => isRevealed && revealedMs > 0,

  // 승부가 난 순간 폭죽이 터지고, 공개하면 당첨자가 가운데로 나온다. ms: 승부가 난 뒤 공개하기 전까지 지난 시간
  // 당첨자가 여럿이면 name, color, from 대신 people: [{ name, color, from }]을 넣고, 머리 위 자리도 목록으로 돌려받는다.
  finale(ctx, w, h, { ms, isRevealed, revealedMs, name, color, from, people = [{ name, color, from }], shade = 0.72, carry = null }) {
    if (ms <= 0) return undefined;
    const total = ms + (isRevealed ? revealedMs : 0), zoom = isRevealed ? this.smooth(revealedMs / 800) : 0;
    let head;
    if (!this.isOut(isRevealed, revealedMs)) GameTools.popper(ctx, w, h, total);
    else head = GameTools.heroes(ctx, { left: 0, top: 0, width: w, height: h }, { people, zoom, ms: total, shade, carry });
    if (zoom < 1) {
      ctx.save();
      this.pop(ctx, w, h * 0.3 - zoom * h * 0.2, people.length > 1 ? '당첨!' : '우승!', Math.min(w, h) * 0.2 * (1 - zoom), total);
      ctx.restore();
    }
    return head;
  }
};
